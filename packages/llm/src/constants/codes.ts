/**
 * Codes carried by LLM results and error chunks.
 *
 * They are machine identifiers: the host maps them to wording and decides what to retry.
 */
export const LLM_CODE = {
  /** The operation succeeded. */
  SUCCESS: 'LLM_SUCCESS',
  /** The `llm` configuration does not match the required shape. */
  INVALID_CONFIG: 'LLM_INVALID_CONFIG',
  /** The request cannot be expressed in the selected protocol. */
  INVALID_REQUEST: 'LLM_INVALID_REQUEST',
  /** Writing the active model id through the injected config failed. */
  CONFIG_WRITE_FAILED: 'LLM_CONFIG_WRITE_FAILED',
  /** The HTTP request failed before a response arrived (DNS, network, TLS). */
  REQUEST_FAILED: 'LLM_REQUEST_FAILED',
  /** The provider answered with a non-2xx HTTP status. */
  HTTP_ERROR: 'LLM_HTTP_ERROR',
  /** The provider reported an error inside a 2xx response. */
  PROVIDER_ERROR: 'LLM_PROVIDER_ERROR',
  /** The response body was not a valid SSE stream of chat chunks. */
  STREAM_INVALID: 'LLM_STREAM_INVALID',
  /** The caller's AbortSignal canceled the request or stream. */
  ABORTED: 'LLM_ABORTED',
  /** The configured timeout expired before the stream ended. */
  TIMEOUT: 'LLM_TIMEOUT',
} as const
