import { z } from 'zod';

export const HALISI_DEFAULT_BASE_URL = 'https://api.halisi.ai/v1';
export const HALISI_MAX_BASE64_LENGTH = 8_000_000;

const consent = z.literal(true);

export function normalizeHalisiBase64Jpeg(rawInput: string): string {
  const stripped = rawInput.trim().replace(/^data:image\/jpe?g;base64,/i, '');
  return stripped.replace(/\s+/g, '');
}

export const halisiJpegBase64Schema = z
  .string()
  .transform(normalizeHalisiBase64Jpeg)
  .refine(
    (val) =>
      val.length >= 64 &&
      val.length <= HALISI_MAX_BASE64_LENGTH &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(val),
    {
      message: 'Image JPEG Base64 invalide ou trop volumineuse (max 8 millions de caractères).',
    },
  );

export type HalisiQuestionId =
  | 'q001'
  | 'q002'
  | 'q003'
  | 'q004'
  | 'q005'
  | 'q006'
  | 'q007'
  | 'q008'
  | 'q009'
  | 'q010';

export type HalisiQuestionOption = {
  labelFr: string;
  apiValue: string;
};

export type HalisiQuestionDef = {
  id: HalisiQuestionId;
  section: 'general' | 'activity';
  questionFr: string;
  options: readonly HalisiQuestionOption[];
};

export const HALISI_CREDIT_QUESTIONS = [
  {
    id: 'q001',
    section: 'general',
    questionFr: 'Durée du prêt',
    options: [
      { labelFr: 'Moins de 12 mois', apiValue: 'less than 12 months' },
      { labelFr: '12 à 24 mois', apiValue: '12-24 months' },
      { labelFr: 'Plus de 24 mois', apiValue: 'Over 24 months' },
    ],
  },
  {
    id: 'q002',
    section: 'general',
    questionFr: 'Statut résidentiel',
    options: [
      { labelFr: 'Propriétaire', apiValue: 'Owner' },
      { labelFr: 'Locataire', apiValue: 'Tenant' },
    ],
  },
  {
    id: 'q003',
    section: 'general',
    questionFr: 'Historique de remboursement des prêts',
    options: [
      { labelFr: 'Toujours remboursés à temps', apiValue: 'Always repaid on time' },
      { labelFr: 'Retards occasionnels', apiValue: 'Occasional late repayments' },
      { labelFr: 'Défaut de paiement antérieur', apiValue: 'Previous default' },
    ],
  },
  {
    id: 'q004',
    section: 'general',
    questionFr: 'Dettes existantes',
    options: [
      { labelFr: 'Aucune dette', apiValue: 'No existing debt' },
      { labelFr: 'Endettement modéré', apiValue: 'Moderate existing debt' },
      { labelFr: 'Endettement élevé', apiValue: 'High existing debt' },
    ],
  },
  {
    id: 'q005',
    section: 'general',
    questionFr: 'Stabilité des revenus',
    options: [
      { labelFr: 'Stables toute l’année', apiValue: 'Stable throughout the year' },
      { labelFr: 'Saisonniers mais prévisibles', apiValue: 'Seasonal but predictable' },
      { labelFr: 'Irréguliers ou imprévisibles', apiValue: 'Irregular or unpredictable' },
    ],
  },
  {
    id: 'q006',
    section: 'general',
    questionFr: 'Épargne ou réserve d’urgence',
    options: [
      { labelFr: 'Plus de 6 mois de dépenses', apiValue: 'More than 6 months of expenses' },
      { labelFr: '1 à 6 mois de dépenses', apiValue: '1-6 months of expenses' },
      { labelFr: 'Pas de réserve significative', apiValue: 'No meaningful reserve' },
    ],
  },
  {
    id: 'q007',
    section: 'general',
    questionFr: 'Diversification des revenus',
    options: [
      { labelFr: 'Plusieurs sources indépendantes', apiValue: 'Multiple independent income sources' },
      { labelFr: 'Deux sources de revenus', apiValue: 'Two income sources' },
      { labelFr: 'Une seule source de revenus', apiValue: 'Single income source' },
    ],
  },
  {
    id: 'q008',
    section: 'activity',
    questionFr: 'Évolution du chiffre d’affaires',
    options: [
      { labelFr: 'En hausse', apiValue: 'Increasing' },
      { labelFr: 'Stable', apiValue: 'Stable' },
      { labelFr: 'En baisse', apiValue: 'Declining' },
    ],
  },
  {
    id: 'q009',
    section: 'activity',
    questionFr: 'Flux de trésorerie d’exploitation',
    options: [
      { labelFr: 'Toujours positifs', apiValue: 'Consistently positive' },
      { labelFr: 'Variables mais généralement positifs', apiValue: 'Variable but generally positive' },
      { labelFr: 'Souvent négatifs', apiValue: 'Frequently negative' },
    ],
  },
  {
    id: 'q010',
    section: 'activity',
    questionFr: 'Concentration de la clientèle',
    options: [
      { labelFr: 'Clientèle diversifiée', apiValue: 'Diversified customer base' },
      { labelFr: 'Clientèle modérément concentrée', apiValue: 'Moderately concentrated' },
      { labelFr: 'Forte dépendance à un ou quelques clients', apiValue: 'Highly dependent on one or few customers' },
    ],
  },
] as const satisfies readonly HalisiQuestionDef[];

export const DEFAULT_HALISI_CREDIT_ANSWERS: HalisiCreditAnswers = {
  q001: 'less than 12 months',
  q002: 'Owner',
  q003: 'Always repaid on time',
  q004: 'No existing debt',
  q005: 'Seasonal but predictable',
  q006: '1-6 months of expenses',
  q007: 'Two income sources',
  q008: 'Stable',
  q009: 'Variable but generally positive',
  q010: 'Moderately concentrated',
};

export const halisiCreditAnswersSchema = z
  .object({
    q001: z.enum(['less than 12 months', '12-24 months', 'Over 24 months']),
    q002: z.enum(['Owner', 'Tenant']),
    q003: z.enum(['Always repaid on time', 'Occasional late repayments', 'Previous default']),
    q004: z.enum(['No existing debt', 'Moderate existing debt', 'High existing debt']),
    q005: z.enum([
      'Stable throughout the year',
      'Seasonal but predictable',
      'Irregular or unpredictable',
    ]),
    q006: z.enum([
      'More than 6 months of expenses',
      '1-6 months of expenses',
      'No meaningful reserve',
    ]),
    q007: z.enum([
      'Multiple independent income sources',
      'Two income sources',
      'Single income source',
    ]),
    q008: z.enum(['Increasing', 'Stable', 'Declining']),
    q009: z.enum([
      'Consistently positive',
      'Variable but generally positive',
      'Frequently negative',
    ]),
    q010: z.enum([
      'Diversified customer base',
      'Moderately concentrated',
      'Highly dependent on one or few customers',
    ]),
  })
  .strict();

export type HalisiCreditAnswers = z.infer<typeof halisiCreditAnswersSchema>;

export const halisiBiometricEnrollInputSchema = z
  .object({
    image: halisiJpegBase64Schema,
    consent,
  })
  .strict();

export const halisiBiometricVerifyInputSchema = z
  .object({
    image: halisiJpegBase64Schema,
    consent,
    sealedReference: z.string().trim().min(16).max(4096).optional(),
  })
  .strict();

export const halisiCreditAssessmentInputSchema = z
  .object({
    loanAmount: z.number().finite().positive(),
    annualIncome: z.number().finite().positive(),
    answers: halisiCreditAnswersSchema,
    consent,
    verificationToken: z.string().trim().min(16).max(2048).optional(),
  })
  .strict();

// Legacy preparation schemas retained for backward compatibility & validation tests
export const kycDraftSchema = z
  .object({
    fullName: z.string().trim().min(1).max(200),
    phone: z.string().trim().min(1).max(40),
    consent,
  })
  .strict();

export const selfieDraftSchema = z
  .object({
    purpose: z.enum(['enrollment', 'verification']),
    consent,
  })
  .strict();

export const creditDraftSchema = z
  .object({
    activity: z.enum(['culture', 'elevage', 'mixte']),
    purpose: z.string().trim().min(1).max(2000),
    amount: z.number().finite().positive(),
    currency: z.string().trim().length(3),
    monthlyIncome: z.number().finite().nonnegative(),
    monthlyExpenses: z.number().finite().nonnegative(),
    consent,
  })
  .strict();

export type HalisiPreparationResult = {
  status: 'not_connected' | 'ready';
  code: 'HALISI_NOT_CONFIGURED' | 'HALISI_READY';
  message: string;
};

export type HalisiEnrollResult =
  | {
      ok: true;
      status: 'enrolled';
      identifierMasked: string;
      sealedReference: string;
      bbox: number[];
      detectionScore: number;
      message: string;
    }
  | {
      ok: false;
      status: 'retry_required' | 'not_configured' | 'error';
      code: string;
      requestId?: string;
      message: string;
    };

export type HalisiVerifyResult =
  | {
      ok: true;
      status: 'verified';
      match: true;
      score: number;
      detectionScore: number;
      verificationToken: string;
      message: string;
    }
  | {
      ok: false;
      status: 'failed' | 'retry_required' | 'not_configured' | 'error';
      match: false | null;
      score: number | null;
      code: string;
      requestId?: string;
      message: string;
    };

export type HalisiCreditRiskResult =
  | {
      ok: true;
      loanType: string;
      riskLevel: 'low' | 'medium' | 'high';
      finalRiskLevel: string;
      finalInterestRate: string;
      financialRiskFloor: string | null;
      decisionReason: string;
      advisory: string;
      requestId?: string;
    }
  | {
      ok: false;
      code: string;
      requestId?: string;
      message: string;
    };