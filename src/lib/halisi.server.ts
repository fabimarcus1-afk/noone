import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import {
  HALISI_DEFAULT_BASE_URL,
  type HalisiCreditAnswers,
  type HalisiCreditRiskResult,
  type HalisiEnrollResult,
  type HalisiPreparationResult,
  type HalisiVerifyResult,
} from './halisi.contracts';

export type HalisiServerConfig = {
  baseUrl?: string | undefined;
  apiKey?: string | undefined;
  clientId?: string | undefined;
  clientSecret?: string | undefined;
};

type BiometricRefRecord = {
  identifier: string;
  signature: string;
};

type VerifiedSessionRecord = {
  identifier: string;
  verifiedAt: number;
};

const EPHEMERAL_FALLBACK_KEY = randomBytes(32);
const enrolledStore = new Map<string, BiometricRefRecord>();
const verifiedStore = new Map<string, VerifiedSessionRecord>();
const VERIFICATION_TTL_MS = 30 * 60 * 1000;

function getVaultKey(): Buffer {
  const secretMaterial =
    process.env['HALISI_REF_SECRET'] ||
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
    process.env['HALISI_API_KEY'];
  if (!secretMaterial) {
    return EPHEMERAL_FALLBACK_KEY;
  }
  return createHash('sha256').update(secretMaterial).digest();
}

function sealForUser(userId: string, payload: object): string {
  const key = getVaultKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(userId, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function unsealForUser<T>(userId: string, token: string): T | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', getVaultKey(), iv);
    decipher.setAAD(Buffer.from(userId, 'utf8'));
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

export function maskIdentifier(identifier: string): string {
  const clean = identifier.trim();
  if (clean.length <= 12) return '****';
  return `${clean.slice(0, 8)}…${clean.slice(-4)}`;
}

export function isSafeHalisiOrigin(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host === '::1' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^(?:fc|fd|fe80)/i.test(host.replace(/^\[|\]$/g, ''))
    ) {
      return false;
    }
    return Boolean(host);
  } catch {
    return false;
  }
}

function resolveHalisiRuntimeConfig(config: HalisiServerConfig): {
  baseUrl: string;
  apiKey: string;
} | null {
  const apiKey = config.apiKey?.trim() ?? '';
  const rawBase = (config.baseUrl?.trim() || (apiKey ? HALISI_DEFAULT_BASE_URL : '')).replace(
    /\/+$/,
    '',
  );
  if (!apiKey || !rawBase || !isSafeHalisiOrigin(rawBase)) {
    return null;
  }
  return { baseUrl: rawBase, apiKey };
}

// Never serialize, log, or return credentials from this function.
export function prepareHalisiBoundary(config: HalisiServerConfig): HalisiPreparationResult {
  const resolved = resolveHalisiRuntimeConfig(config);
  if (!resolved) {
    return {
      status: 'not_connected',
      code: 'HALISI_NOT_CONFIGURED',
      message:
        'Clé HALISI_API_KEY manquante côté serveur. Ajoutez-la dans vos secrets pour activer les API Halisi.',
    };
  }
  return {
    status: 'ready',
    code: 'HALISI_READY',
    message: 'API HALISI Finance v1.0 configurées et prêtes côté serveur.',
  };
}

const HALISI_ERROR_MESSAGES_FR: Record<string, string> = {
  invalid_json: 'Requête JSON invalide envoyée à la passerelle.',
  missing_image: 'Aucune image JPEG fournie. Prenez ou sélectionnez un selfie.',
  invalid_base64: 'Encodage d’image invalide. Reprenez ou importez une nouvelle photo JPEG.',
  invalid_image_format: 'Format non pris en charge. Utilisez uniquement une image JPEG.',
  invalid_jpeg: 'Image JPEG illisible. Exportez ou reprenez une nouvelle photo.',
  image_too_large: 'La photo est trop lourde (limite 8 Mo). Utilisez une capture carrée plus légère.',
  invalid_image_dimensions: 'La résolution de la photo dépasse 16 millions de pixels.',
  invalid_identifier: 'Référence biométrique invalide. Veuillez réinscrire votre visage.',
  invalid_signature: 'Signature biométrique invalide. Veuillez réinscrire votre visage.',
  invalid_currency: 'Seule la devise USD est acceptée par Halisi.',
  invalid_number: 'Le montant du prêt et le revenu annuel doivent être positifs.',
  invalid_ratio: 'Vérifiez la cohérence entre le montant demandé et votre revenu annuel.',
  invalid_answers: 'Les réponses du questionnaire sont incomplètes.',
  invalid_question_ids: 'Toutes les questions obligatoires (q001 à q010) doivent être remplies.',
  invalid_answer: 'Une des réponses sélectionnées n’est pas reconnue par Halisi.',
  unsupported_loan_type: 'Type de prêt non accepté par ce contrat.',
  unsupported_species: 'Paramètre non supporté par ce endpoint.',
  invalid_rect: 'Zone de cadrage invalide.',
  face_not_detected:
    'Aucun visage détecté clairement. Reprenez une photo nette, centrée, de face et bien éclairée.',
  processing_failed: 'Le service Halisi a rencontré une erreur temporaire. Veuillez réessayer.',
};

function translateHalisiError(
  status: number,
  body: Record<string, unknown> | null,
): { code: string; message: string } {
  const errCode = typeof body?.['error'] === 'string' ? body['error'] : '';
  if (status === 401) {
    return {
      code: 'unauthorized',
      message:
        'Clé d’abonnement Halisi absente, invalide ou expirée (401). Vérifiez HALISI_API_KEY côté serveur.',
    };
  }
  if (status === 404) {
    return {
      code: 'not_found',
      message: 'Endpoint Halisi introuvable (404). Vérifiez HALISI_BASE_URL (https://api.halisi.ai/v1).',
    };
  }
  if (status === 429) {
    return {
      code: 'rate_limited',
      message: 'Trop de requêtes envoyées à Halisi (429). Patientez quelques instants avant de réessayer.',
    };
  }
  if (errCode && HALISI_ERROR_MESSAGES_FR[errCode]) {
    return {
      code: errCode,
      message: HALISI_ERROR_MESSAGES_FR[errCode],
    };
  }
  if (status === 422) {
    return {
      code: 'face_not_detected',
      message: HALISI_ERROR_MESSAGES_FR['face_not_detected']!,
    };
  }
  if (status >= 500) {
    return {
      code: 'processing_failed',
      message: HALISI_ERROR_MESSAGES_FR['processing_failed']!,
    };
  }
  return {
    code: errCode || `http_${status}`,
    message: 'Halisi n’a pas pu traiter la requête. Vérifiez vos informations et réessayez.',
  };
}

async function postHalisiJson(
  config: { baseUrl: string; apiKey: string },
  endpointPath: '/biometric-enrollment' | '/biometric-verification' | '/credit-risk-assessment',
  payload: object,
  retryOnceOn5xx = true,
): Promise<{
  httpStatus: number;
  body: Record<string, unknown> | null;
  requestId?: string;
}> {
  const url = `${config.baseUrl}${endpointPath}`;
  const attempt = async () => {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Ocp-Apim-Subscription-Key': config.apiKey,
      },
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    let body: Record<string, unknown> | null = null;
    try {
      body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      body = null;
    }
    const headerReqId = response.headers.get('X-Request-ID') || response.headers.get('x-request-id');
    const bodyReqId = typeof body?.['request_id'] === 'string' ? body['request_id'] : undefined;
    const requestId = bodyReqId || headerReqId || undefined;
    return {
      httpStatus: response.status,
      body,
      ...(requestId ? { requestId } : {}),
    };
  };

  const first = await attempt();
  if (retryOnceOn5xx && first.httpStatus >= 500 && first.httpStatus <= 504) {
    await new Promise((r) => setTimeout(r, 450));
    return attempt();
  }
  return first;
}

export async function enrollHalisiBiometricOnServer(
  userId: string,
  imageBase64: string,
  config: HalisiServerConfig,
): Promise<HalisiEnrollResult> {
  const resolved = resolveHalisiRuntimeConfig(config);
  if (!resolved) {
    return {
      ok: false,
      status: 'not_configured',
      code: 'HALISI_NOT_CONFIGURED',
      message:
        'Ajoutez HALISI_API_KEY dans les secrets serveur pour activer l’inscription biométrique Halisi.',
    };
  }

  try {
    const res = await postHalisiJson(resolved, '/biometric-enrollment', { image: imageBase64 });
    const data = res.body;

    if (res.httpStatus === 200 && data?.['status'] === 'enrolled') {
      const identifier = typeof data['identifier'] === 'string' ? data['identifier'] : '';
      const signature = typeof data['signature'] === 'string' ? data['signature'] : '';
      const bbox = Array.isArray(data['bbox'])
        ? data['bbox'].filter((n): n is number => typeof n === 'number')
        : [];
      const detectionScore =
        typeof data['detection_score'] === 'number' ? data['detection_score'] : 0;

      if (!identifier || !signature) {
        return {
          ok: false,
          status: 'error',
          code: 'invalid_provider_response',
          ...(res.requestId ? { requestId: res.requestId } : {}),
          message: 'Réponse d’inscription Halisi incomplète. Veuillez réessayer.',
        };
      }

      enrolledStore.set(userId, { identifier, signature });
      verifiedStore.delete(userId);
      const sealedReference = sealForUser(userId, {
        userId,
        identifier,
        signature,
        enrolledAt: Date.now(),
      });

      return {
        ok: true,
        status: 'enrolled',
        identifierMasked: maskIdentifier(identifier),
        sealedReference,
        bbox,
        detectionScore,
        message: 'Visage inscrit avec succès auprès de Halisi.',
      };
    }

    const translated = translateHalisiError(res.httpStatus, data);
    if (res.httpStatus === 422 || data?.['status'] === 'retry_required') {
      return {
        ok: false,
        status: 'retry_required',
        code: translated.code,
        ...(res.requestId ? { requestId: res.requestId } : {}),
        message: translated.message,
      };
    }

    return {
      ok: false,
      status: 'error',
      code: translated.code,
      ...(res.requestId ? { requestId: res.requestId } : {}),
      message: translated.message,
    };
  } catch {
    return {
      ok: false,
      status: 'error',
      code: 'network_error',
      message: 'Impossible de joindre Halisi pour le moment. Vérifiez votre connexion Internet.',
    };
  }
}

export async function verifyHalisiBiometricOnServer(
  userId: string,
  imageBase64: string,
  sealedReference: string | undefined,
  config: HalisiServerConfig,
): Promise<HalisiVerifyResult> {
  const resolved = resolveHalisiRuntimeConfig(config);
  if (!resolved) {
    return {
      ok: false,
      status: 'not_configured',
      match: null,
      score: null,
      code: 'HALISI_NOT_CONFIGURED',
      message:
        'Ajoutez HALISI_API_KEY dans les secrets serveur pour activer la vérification biométrique.',
    };
  }

  let ref: BiometricRefRecord | null = enrolledStore.get(userId) ?? null;
  if (!ref && sealedReference) {
    const unsealed = unsealForUser<{
      userId?: string;
      identifier?: string;
      signature?: string;
    }>(userId, sealedReference);
    if (unsealed && unsealed.userId === userId && unsealed.identifier && unsealed.signature) {
      ref = { identifier: unsealed.identifier, signature: unsealed.signature };
      enrolledStore.set(userId, ref);
    }
  }

  if (!ref) {
    return {
      ok: false,
      status: 'error',
      match: null,
      score: null,
      code: 'enrollment_required',
      message:
        'Aucune inscription biométrique trouvée pour votre compte. Inscrivez d’abord votre visage sur « Identité & KYC ».',
    };
  }

  try {
    const res = await postHalisiJson(resolved, '/biometric-verification', {
      image: imageBase64,
      identifier: ref.identifier,
      signature: ref.signature,
    });
    const data = res.body;

    if (res.httpStatus === 200) {
      const match = data?.['match'] === true;
      const status = typeof data?.['status'] === 'string' ? data['status'] : '';
      const score = typeof data?.['score'] === 'number' ? data['score'] : 0;
      const detectionScore =
        typeof data?.['detection_score'] === 'number' ? data['detection_score'] : 0;

      if (match && status === 'verified') {
        const verifiedAt = Date.now();
        verifiedStore.set(userId, { identifier: ref.identifier, verifiedAt });
        const verificationToken = sealForUser(userId, {
          userId,
          identifier: ref.identifier,
          verifiedAt,
        });
        return {
          ok: true,
          status: 'verified',
          match: true,
          score,
          detectionScore,
          verificationToken,
          message: 'Identité vérifiée avec succès par Halisi.',
        };
      }

      verifiedStore.delete(userId);
      return {
        ok: false,
        status: status === 'retry_required' ? 'retry_required' : 'failed',
        match: false,
        score,
        code: status === 'retry_required' ? 'face_not_detected' : 'verification_failed',
        message:
          status === 'retry_required'
            ? HALISI_ERROR_MESSAGES_FR['face_not_detected']!
            : 'Le visage capturé ne correspond pas à la référence inscrite. Reprenez une photo nette et de face.',
      };
    }

    const translated = translateHalisiError(res.httpStatus, data);
    if (res.httpStatus === 422 || data?.['status'] === 'retry_required') {
      return {
        ok: false,
        status: 'retry_required',
        match: null,
        score: null,
        code: translated.code,
        ...(res.requestId ? { requestId: res.requestId } : {}),
        message: translated.message,
      };
    }

    return {
      ok: false,
      status: 'error',
      match: null,
      score: null,
      code: translated.code,
      ...(res.requestId ? { requestId: res.requestId } : {}),
      message: translated.message,
    };
  } catch {
    return {
      ok: false,
      status: 'error',
      match: null,
      score: null,
      code: 'network_error',
      message: 'Impossible de joindre Halisi pour vérifier le visage. Réessayez.',
    };
  }
}

export async function assessHalisiCreditRiskOnServer(
  userId: string,
  input: {
    loanAmount: number;
    annualIncome: number;
    answers: HalisiCreditAnswers;
    verificationToken?: string | undefined;
  },
  config: HalisiServerConfig,
): Promise<HalisiCreditRiskResult> {
  const resolved = resolveHalisiRuntimeConfig(config);
  if (!resolved) {
    return {
      ok: false,
      code: 'HALISI_NOT_CONFIGURED',
      message:
        'Ajoutez HALISI_API_KEY dans les secrets serveur pour activer l’évaluation de risque Halisi.',
    };
  }

  let verified = verifiedStore.get(userId) ?? null;
  if (
    (!verified || Date.now() - verified.verifiedAt > VERIFICATION_TTL_MS) &&
    input.verificationToken
  ) {
    const unsealed = unsealForUser<{
      userId?: string;
      identifier?: string;
      verifiedAt?: number;
    }>(userId, input.verificationToken);
    if (
      unsealed &&
      unsealed.userId === userId &&
      unsealed.identifier &&
      typeof unsealed.verifiedAt === 'number' &&
      Date.now() - unsealed.verifiedAt <= VERIFICATION_TTL_MS
    ) {
      verified = { identifier: unsealed.identifier, verifiedAt: unsealed.verifiedAt };
      verifiedStore.set(userId, verified);
    }
  }

  if (!verified || Date.now() - verified.verifiedAt > VERIFICATION_TTL_MS) {
    return {
      ok: false,
      code: 'biometric_verification_required',
      message:
        'La vérification biométrique (match = true) est obligatoire avant l’évaluation du risque de crédit.',
    };
  }

  try {
    // Exact Halisi v1.0 wire payload: currency fixed to USD, no loan_type, no species, no q011/q012.
    const wirePayload = {
      currency: 'USD',
      loan_amount: input.loanAmount,
      annual_income: input.annualIncome,
      answers: input.answers,
    };

    const res = await postHalisiJson(resolved, '/credit-risk-assessment', wirePayload);
    const data = res.body;

    if (res.httpStatus === 200 && data) {
      const riskLevelRaw = data['riskLevel'];
      const riskLevel =
        riskLevelRaw === 'low' || riskLevelRaw === 'medium' || riskLevelRaw === 'high'
          ? riskLevelRaw
          : 'medium';
      const finalRiskLevel =
        typeof data['final_risk_level'] === 'string'
          ? data['final_risk_level']
          : riskLevel === 'low'
            ? 'Low Risk'
            : riskLevel === 'high'
              ? 'High Risk'
              : 'Medium Risk';
      const finalInterestRate =
        typeof data['final_interest_rate'] === 'string' ? data['final_interest_rate'] : '—';
      const financialRiskFloor =
        typeof data['financial_risk_floor'] === 'string' ? data['financial_risk_floor'] : null;
      const decisionReason =
        typeof data['decision_reason'] === 'string'
          ? data['decision_reason']
          : 'Résultat indicatif calculé par Halisi.';
      const advisory =
        typeof data['advisory'] === 'string'
          ? data['advisory']
          : 'Évaluation indicative uniquement ; ne constitue pas une décision d’octroi.';

      return {
        ok: true,
        loanType:
          typeof data['loan_type'] === 'string' ? data['loan_type'] : 'Small Business Growth',
        riskLevel,
        finalRiskLevel,
        finalInterestRate,
        financialRiskFloor,
        decisionReason,
        advisory,
        ...(res.requestId ? { requestId: res.requestId } : {}),
      };
    }

    const translated = translateHalisiError(res.httpStatus, data);
    return {
      ok: false,
      code: translated.code,
      ...(res.requestId ? { requestId: res.requestId } : {}),
      message: translated.message,
    };
  } catch {
    return {
      ok: false,
      code: 'network_error',
      message: 'Impossible de joindre Halisi pour évaluer le risque de crédit.',
    };
  }
}