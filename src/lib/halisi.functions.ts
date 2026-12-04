import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  creditDraftSchema,
  halisiBiometricEnrollInputSchema,
  halisiBiometricVerifyInputSchema,
  halisiCreditAssessmentInputSchema,
  kycDraftSchema,
  selfieDraftSchema,
} from './halisi.contracts';

function readServerHalisiEnv() {
  return {
    baseUrl: process.env['HALISI_BASE_URL'],
    apiKey: process.env['HALISI_API_KEY'],
    clientId: process.env['HALISI_CLIENT_ID'],
    clientSecret: process.env['HALISI_CLIENT_SECRET'],
  };
}

export const getHalisiStatus = createServerFn({ method: 'GET' }).handler(async () => {
  const { prepareHalisiBoundary } = await import('./halisi.server');
  return prepareHalisiBoundary(readServerHalisiEnv());
});

export const enrollHalisiBiometric = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => halisiBiometricEnrollInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { enrollHalisiBiometricOnServer } = await import('./halisi.server');
    return enrollHalisiBiometricOnServer(context.userId, data.image, readServerHalisiEnv());
  });

export const verifyHalisiBiometric = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => halisiBiometricVerifyInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { verifyHalisiBiometricOnServer } = await import('./halisi.server');
    return verifyHalisiBiometricOnServer(
      context.userId,
      data.image,
      data.sealedReference,
      readServerHalisiEnv(),
    );
  });

export const assessHalisiCreditRisk = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => halisiCreditAssessmentInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assessHalisiCreditRiskOnServer } = await import('./halisi.server');
    return assessHalisiCreditRiskOnServer(
      context.userId,
      {
        loanAmount: data.loanAmount,
        annualIncome: data.annualIncome,
        answers: data.answers,
        verificationToken: data.verificationToken,
      },
      readServerHalisiEnv(),
    );
  });

export const prepareHalisiKyc = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => kycDraftSchema.parse(input))
  .handler(async () => {
    const { prepareHalisiBoundary } = await import('./halisi.server');
    return prepareHalisiBoundary(readServerHalisiEnv());
  });

export const prepareHalisiSelfie = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => selfieDraftSchema.parse(input))
  .handler(async () => {
    const { prepareHalisiBoundary } = await import('./halisi.server');
    return prepareHalisiBoundary(readServerHalisiEnv());
  });

export const prepareHalisiMicrocredit = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => creditDraftSchema.parse(input))
  .handler(async () => {
    const { prepareHalisiBoundary } = await import('./halisi.server');
    return prepareHalisiBoundary(readServerHalisiEnv());
  });