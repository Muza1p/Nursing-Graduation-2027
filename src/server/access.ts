import type { RequestHandler } from 'express';
import config from '../../firebase-applet-config.json';
export async function authorize(
  header: string | undefined,
  scope: 'user' | 'staff' | 'owner',
) {
  if (!header?.startsWith('Bearer ')) return null;
  try {
    const signal = AbortSignal.timeout(9000);
    const check = await fetch(
      'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' +
        config.apiKey,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: header.slice(7) }),
        signal,
      },
    );
    if (!check.ok) return null;
    const account = (await check.json()).users?.[0];
    const uid = account?.localId;
    if (!uid || account.disabled) return null;
    const owner = Boolean(
      (account.emailVerified === true &&
        account.email?.toLowerCase() === 'mustafaaalihassonkazh@gmail.com') ||
      account.phoneNumber === '+9647800088386',
    );
    let staff = false,
      finance = owner;
    if (!owner && scope === 'owner') return null;
    if (!owner && scope === 'staff') {
      const access = await fetch(
        'https://firestore.googleapis.com/v1/projects/' +
          config.projectId +
          '/databases/' +
          config.firestoreDatabaseId +
          '/documents/admins/' +
          encodeURIComponent(uid),
        { headers: { Authorization: header }, signal },
      );
      if (!access.ok) return null;
      const fields = (await access.json()).fields;
      staff =
        fields?.reviewedV2?.booleanValue === true &&
        [
          'moderator',
          'admin',
          'finance_manager',
          'event_manager',
          'gallery_moderator',
          'notification_manager',
        ].includes(fields.role?.stringValue);
      if (!staff) return null;
      finance =
        fields.permissions?.mapValue?.fields?.view_payments_list
          ?.booleanValue === true;
    }
    return {
      userId: uid,
      clientSessionKey: uid,
      userRole: owner ? 'admin' : staff ? 'supervisor' : 'student',
      isSuperAdmin: owner,
      isModerator: staff,
      canViewFinances: finance,
      role: owner ? 'admin' : staff ? 'supervisor' : 'student',
    };
  } catch {
    return null;
  }
}
export const protect: RequestHandler = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const route = req.path.toLowerCase().replace(/\/+$/, '');
  if (route === '/api/telegram/webhook') {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (!secret || req.get('x-telegram-bot-api-secret-token') !== secret) {
      res.sendStatus(401);
      return;
    }
    return next();
  }
  if (route === '/api/ai-studio/status' && req.method === 'GET') return next();
  const scope = route.startsWith('/api/ai-center/')
    ? 'staff'
    : route.startsWith('/api/telegram/') &&
        route !== '/api/telegram/create-link-token'
      ? 'owner'
      : 'user';
  const verified = await authorize(req.get('Authorization'), scope);
  if (
    !verified ||
    (!verified.canViewFinances && route.endsWith('/analyze-financials'))
  ) {
    res
      .status(403)
      .json({ ok: false, message: 'يرجى التحقق من الحساب والصلاحيات.' });
    return;
  }
  req.body = { ...req.body, ...verified };
  next();
};
