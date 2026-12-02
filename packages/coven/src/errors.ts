/**
 * Thrown by LLMProvider constructor when one or more required environment
 * variables (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL) are absent.
 */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
    Object.setPrototypeOf(this, ConfigError.prototype);
  }
}

/**
 * Thrown by LLMProvider.chat when the API returns an HTTP 4xx or 5xx response.
 * Stores the HTTP status code and the raw response body for diagnostics.
 */
export class ApiError extends Error {
  public readonly status: number;
  public readonly body: string;

  constructor(status: number, body: string) {
    super(`API error ${status}: ${body}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

/**
 * Thrown by LLMProvider.chat when the request fails due to a network error
 * or no response is received within the 30-second timeout window.
 */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
    Object.setPrototypeOf(this, NetworkError.prototype);
  }
}

/**
 * Thrown by MockProvider.chat when chat() is called but no scripted responses
 * remain in the queue.
 */
export class QueueExhaustedError extends Error {
  constructor() {
    super('MockProvider response queue is exhausted');
    this.name = 'QueueExhaustedError';
    Object.setPrototypeOf(this, QueueExhaustedError.prototype);
  }
}
