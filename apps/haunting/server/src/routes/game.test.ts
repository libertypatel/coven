import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../index';
import { ScriptedProvider } from '../lib/scripted-provider';
import { ROOMS } from '../lib/rooms';
import { clearLastTurn } from '../lib/turn';

describe('game routes', () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    clearLastTurn();
    app = createApp(new ScriptedProvider());
  });

  it('POST /game/answer returns 400 on empty or whitespace answer', async () => {
    for (const body of [{ answer: '' }, { answer: '   ' }, {}]) {
      const res = await request(app).post('/game/answer').send(body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Answer cannot be empty' });
    }
  });

  it('POST /game/answer returns 409 once the game is complete', async () => {
    await request(app).post('/game/start');
    for (const room of ROOMS) {
      const res = await request(app).post('/game/answer').send({ answer: room.acceptedAnswers[0] });
      expect(res.status).toBe(200);
    }
    const res = await request(app).post('/game/answer').send({ answer: 'anything' });
    expect(res.status).toBe(409);
  });

  it('GET /game/replay returns 404 before the first answer, including after /game/start', async () => {
    expect((await request(app).get('/game/replay')).status).toBe(404);
    await request(app).post('/game/start');
    expect((await request(app).get('/game/replay')).status).toBe(404);
  });

  it('GET /game/replay returns the last answer turn events after an answer', async () => {
    await request(app).post('/game/start');
    const ans = await request(app).post('/game/answer').send({ answer: 'wrong' });
    const res = await request(app).get('/game/replay');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(ans.body.events);
  });
});
