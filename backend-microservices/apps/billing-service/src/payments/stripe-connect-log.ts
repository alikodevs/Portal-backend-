import { Logger } from '@nestjs/common';

const logger = new Logger('StripeConnect');

// Never pass a request body, Stripe resource, error message or SDK exception to a logger.
type Details = {
  trace?: string;
  eventId?: string;
  status?: string;
  card?: string;
  payouts?: string;
  requirements?: string | null;
  renewal?: boolean;
  attempt?: number;
};

export function connectLog(tenant: string, stage: string, details: Details = {}) {
  const record = { tenant, stage, ...details };
  // The standalone launcher suppresses Nest info logs across all services.
  if (process.env.NODE_ENV === 'development' && process.env.STRIPE_TEST_ONLY === 'true') {
    console.info('[StripeConnect]', JSON.stringify({ at: new Date().toISOString(), ...record }));
  } else {
    logger.log(record);
  }
}

export function connectFailure(tenant: string, stage: string, error: unknown, trace?: string) {
  const failure = error as { requestId?: unknown; statusCode?: unknown; type?: unknown; status?: unknown; code?: unknown } | null;
  const status = failure?.statusCode ?? failure?.status;
  logger.warn({
    tenant, stage, trace,
    code: typeof failure?.code === 'string' && [
      'configs_must_match_to_use_account_links', 'accounts_v2_access_blocked',
      'account_dashboard_not_supported', 'parameter_missing', 'parameter_invalid_empty',
      'parameter_unknown', 'url_invalid', 'resource_missing', 'rate_limit',
    ].includes(failure.code) ? failure.code : undefined,
    httpStatus: typeof status === 'number' ? status : undefined,
    requestId: typeof failure?.requestId === 'string' && /^req_[A-Za-z0-9]{1,64}$/.test(failure.requestId)
      ? failure.requestId : undefined,
    type: typeof failure?.type === 'string' && /^Stripe[A-Za-z]{1,40}Error$/.test(failure.type)
      ? failure.type : undefined,
  });
}
