import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.ts';
import { assessmentService } from '../server/services/AssessmentService.ts';
import { diagnosisService, normalizeObjectiveAnswer } from '../server/services/DiagnosisService.ts';
import { geminiService, type GenAIClientLike } from '../server/services/GeminiService.ts';
import { knowledgeGraphService } from '../server/services/KnowledgeGraphService.ts';
import { sessionService } from '../server/services/SessionService.ts';

async function runTests() {
  console.log('Running ingat.ai diagnostic & API verification tests...\n');

  // 1. Knowledge Graph Integrity & Non-Mandatory Arithmetic Sequence
  knowledgeGraphService.validateIntegrity();
  const path = knowledgeGraphService.traceBackwardPrerequisites('simple_interest_calc');
  assert.ok(path.includes('percentage_to_decimal'), 'Backward path must include percentage_to_decimal');
  assert.ok(path.includes('time_period'), 'Backward path must include time_period');
  assert.ok(!path.includes('arithmetic_sequence'), 'Arithmetic sequence must NOT be a mandatory prerequisite of simple_interest_calc');
  assert.equal(path[path.length - 1], 'simple_interest_calc', 'Target concept should be last in topological order');
  console.log('✓ Graph integrity & backward prerequisite traversal passed');

  // 2. Indonesian Numerical Normalization
  assert.equal(normalizeObjectiveAnswer('0,05', 'numerical'), '0.05');
  assert.equal(normalizeObjectiveAnswer('Rp 200.000', 'numerical'), '200000');
  assert.equal(normalizeObjectiveAnswer('2.000.000', 'numerical'), '2000000');
  assert.equal(normalizeObjectiveAnswer('0.08', 'numerical'), '0.08');
  console.log('✓ Indonesian number normalization passed');

  // 3. TC-01: Student understands all prerequisites -> no invented gap
  {
    const s = sessionService.createSession({
      education_level: 'SMA/SMK',
      grade: 'Kelas X',
      subject_id: 'mathematics',
      curriculum: 'Kurikulum Merdeka',
      topic_id: 'simple_interest',
      perceived_difficulty: 'Ingin menguji kesiapan penuh topik Bunga Tunggal',
    });
    sessionService.startAssessment(s.session_id);
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_SI_1', submittedAnswer: '200000', responseTimeMs: 5000 });
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_SI_2', submittedAnswer: '60000', responseTimeMs: 5000 });
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_1', submittedAnswer: '0.05', responseTimeMs: 4000 });
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_2', submittedAnswer: '0,08', responseTimeMs: 4000 });

    const states = sessionService.getSession(s.session_id)!.concept_states;
    assert.equal(states['simple_interest_calc'].status, 'MASTERED');
    assert.equal(states['percentage_to_decimal'].status, 'MASTERED');
    const gaps = Object.values(states).filter((st) => st.status === 'LEARNING_GAP');
    assert.equal(gaps.length, 0, 'TC-01 must not invent any learning gap');
  }
  console.log('✓ TC-01 (no invented learning gap when prerequisites mastered) passed');

  // 4. TC-02: Student repeatedly misunderstands percentage conversion (5% -> 0.5, 8% -> 0.8)
  {
    const s = sessionService.createSession({
      education_level: 'SMA/SMK',
      grade: 'Kelas X',
      subject_id: 'mathematics',
      curriculum: 'Kurikulum Merdeka',
      topic_id: 'simple_interest',
      perceived_difficulty: 'Bingung mengubah persen ke desimal (misal 5% vs 0,5)',
    });
    sessionService.startAssessment(s.session_id);
    const res1 = sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_SI_1', submittedAnswer: '2000000', responseTimeMs: 6000 });
    assert.equal(res1.evidence.implicated_concept_id, 'percentage_to_decimal');
    assert.equal(res1.nextQuestion?.concept_id, 'percentage_to_decimal', 'Adaptive engine must probe percentage_to_decimal next');

    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_1', submittedAnswer: '0.5', responseTimeMs: 4500 });
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_2', submittedAnswer: '0,8', responseTimeMs: 4500 });

    const states = sessionService.getSession(s.session_id)!.concept_states;
    assert.equal(states['percentage_to_decimal'].status, 'LEARNING_GAP');
    assert.ok(states['percentage_to_decimal'].misconception_tags.includes('percent_to_decimal_place_value'));
  }
  console.log('✓ TC-02 (percentage-to-decimal learning gap detection) passed');

  // 5. TC-03: Student understands percentages but makes a multiplication slip
  {
    const qMul = assessmentService.getQuestionById('Q_MUL_3')!;
    const ev = diagnosisService.evaluateAnswer(qMul, '86000', 5000, false);
    assert.equal(ev.is_correct, false);
    assert.equal(ev.error_classification, 'calculation_mistake');
    assert.notEqual(ev.implicated_concept_id, 'percentage_to_decimal');
  }
  console.log('✓ TC-03 (distinguishes arithmetic calculation mistake from conceptual gap) passed');

  // 6. TC-04: Student answers 1 question quickly (guessing risk) -> NOT Mastered
  {
    const s = sessionService.createSession({
      education_level: 'SMA/SMK',
      grade: 'Kelas X',
      subject_id: 'mathematics',
      curriculum: 'Kurikulum Merdeka',
      topic_id: 'simple_interest',
      perceived_difficulty: 'Ingin menguji kesiapan penuh topik Bunga Tunggal',
    });
    sessionService.startAssessment(s.session_id);
    const res = sessionService.submitAnswer({
      sessionId: s.session_id,
      questionId: 'Q_SI_1',
      submittedAnswer: '200000',
      responseTimeMs: 900,
    });
    assert.equal(res.evidence.error_classification, 'guessing_risk');
    assert.equal(res.session.concept_states['simple_interest_calc'].status, 'DEVELOPING');
    assert.equal(res.session.concept_states['simple_interest_calc'].confidence, 'low');
  }
  console.log('✓ TC-04 (guards against guessing / single-answer mastery) passed');

  // 7. TC-05: Inconsistent answers (1 right, 1 wrong on time_period) -> DEVELOPING
  {
    const s = sessionService.createSession({
      education_level: 'SMA/SMK',
      grade: 'Kelas X',
      subject_id: 'mathematics',
      curriculum: 'Kurikulum Merdeka',
      topic_id: 'simple_interest',
      perceived_difficulty: 'Sering keliru menyamakan satuan waktu (bulan vs tahun)',
    });
    sessionService.startAssessment(s.session_id);
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_TIME_1', submittedAnswer: '1/3', responseTimeMs: 4000 });
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_TIME_2', submittedAnswer: '9', responseTimeMs: 4000 });
    const st = sessionService.getSession(s.session_id)!.concept_states['time_period'];
    assert.equal(st.status, 'DEVELOPING');
  }
  console.log('✓ TC-05 (inconsistent answers remain DEVELOPING) passed');

  // 8. TC-08: Remedial completion & non-repeating retest updates status to MASTERED
  {
    const s = sessionService.createSession({
      education_level: 'SMA/SMK',
      grade: 'Kelas X',
      subject_id: 'mathematics',
      curriculum: 'Kurikulum Merdeka',
      topic_id: 'simple_interest',
      perceived_difficulty: 'Bingung mengubah persen ke desimal (misal 5% vs 0,5)',
    });
    sessionService.startAssessment(s.session_id);
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_1', submittedAnswer: '0.5', responseTimeMs: 4000 });
    sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_2', submittedAnswer: '0.8', responseTimeMs: 4000 });
    assert.equal(sessionService.getSession(s.session_id)!.concept_states['percentage_to_decimal'].status, 'LEARNING_GAP');

    sessionService.markRemediationCompleted(s.session_id, 'percentage_to_decimal');
    const retestSession = sessionService.startRetest(s.session_id, 'percentage_to_decimal');
    const r1 = retestSession.current_question!;
    assert.ok(r1.question_id !== 'Q_P2D_1' && r1.question_id !== 'Q_P2D_2', 'Retest must not repeat earlier questions');
    assert.equal(r1.question_id, 'Q_P2D_R1');

    const ans1 = sessionService.submitAnswer({ sessionId: s.session_id, questionId: r1.question_id, submittedAnswer: '0.07', responseTimeMs: 4500 });
    assert.equal(ans1.nextQuestion?.question_id, 'Q_P2D_R2');
    const ans2 = sessionService.submitAnswer({ sessionId: s.session_id, questionId: 'Q_P2D_R2', submittedAnswer: '0,025', responseTimeMs: 4500 });
    assert.equal(ans2.completed, true);
    assert.equal(ans2.session.concept_states['percentage_to_decimal'].status, 'MASTERED');
  }
  console.log('✓ TC-08 (remedial + fresh retest updates LEARNING_GAP -> MASTERED) passed');

  // 9. HTTP Server & TC-06 (invalid JSON from Gemini) + TC-07 (Gemini unavailable) + Key Protection
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // Check curriculum metadata never exposes correct_answer
    const metaRes = await fetch(`${baseUrl}/api/curriculum/metadata`);
    const metaText = await metaRes.text();
    assert.equal(metaRes.status, 200);
    assert.ok(!metaText.includes('correct_answer'), 'Answer keys must never leak in public metadata');

    // Create session via API
    const sessRes = await fetch(`${baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        education_level: 'SMA/SMK',
        grade: 'Kelas X',
        subject_id: 'mathematics',
        curriculum: 'Kurikulum Merdeka',
        topic_id: 'simple_interest',
        perceived_difficulty: 'Ingin menguji kesiapan penuh topik Bunga Tunggal',
      }),
    });
    const sessJson = (await sessRes.json()) as { success: boolean; data: { session_id: string } };
    assert.equal(sessRes.status, 201);
    const sid = sessJson.data.session_id;

    // TC-06: Mock Gemini returning invalid JSON
    const badClient: GenAIClientLike = {
      models: {
        generateContent: async () => ({ text: 'not valid json {{{' }),
      },
    };
    geminiService.setClientForTesting(badClient);
    const tc06Res = await fetch(`${baseUrl}/api/ai/conversation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, message: 'Saya ubah 5% jadi 0,5' }),
    });
    const tc06Json = (await tc06Res.json()) as { success: boolean; error: { code: string } };
    assert.equal(tc06Res.status, 502);
    assert.equal(tc06Json.success, false);
    assert.equal(tc06Json.error.code, 'GEMINI_INVALID_OUTPUT');
    console.log('✓ TC-06 (invalid JSON from Gemini safely handled with HTTP 502) passed');

    // TC-07: Gemini unavailable (missing API key)
    geminiService.setClientForTesting(null);
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const tc07Res = await fetch(`${baseUrl}/api/diagnosis/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid }),
    });
    const tc07Json = (await tc07Res.json()) as { success: boolean; error: { code: string } };
    assert.equal(tc07Res.status, 503);
    assert.equal(tc07Json.success, false);
    assert.equal(tc07Json.error.code, 'GEMINI_KEY_MISSING');
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
    console.log('✓ TC-07 (Gemini API unavailable returns honest HTTP 503 without fabricating diagnosis) passed');
  } finally {
    geminiService.setClientForTesting(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log('\nAll ingat.ai diagnostic & security tests passed successfully.');
}

runTests().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
