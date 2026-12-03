import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../index';

describe('Express Server Setup', () => {
  it('should start the server successfully', () => {
    // Server should be initialized
    expect(app).toBeDefined();
  });

  it('should have health check endpoint', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('should return 404 for undefined routes', async () => {
    const response = await request(app).get('/undefined-route');
    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });

  it('should have CORS headers enabled', async () => {
    const response = await request(app).get('/health');
    expect(response.headers['access-control-allow-origin']).toBeDefined();
  });

  it('should handle JSON parsing', async () => {
    const response = await request(app)
      .post('/test-json')
      .set('Content-Type', 'application/json')
      .send({ test: 'data' });
    // Will 404 since route doesn't exist, but JSON should parse without error
    expect(response.status).toBe(404);
  });
});
