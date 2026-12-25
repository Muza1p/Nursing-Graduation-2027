import {authorize} from '../../src/server/access';
/**
 * Netlify Serverless Function for Telegram Bot Webhook & Dispatch
 * Allows the Nursing Graduation 2027 platform to run Telegram Bot Webhooks,
 * Automatic /start Welcome + Interactive Buttons, One-Click Deep-Link Account Verification,
 * and Batched Notifications seamlessly on Netlify Production as well as Express Server.
 */

interface InMemoryAutoSubscriber {
  id: string;
  chatId: string;
  telegramUsername?: string;
  telegramFirstName?: string;
  telegramLastName?: string;
  invitedUsername?: string;
  inviteToken?: string;
  inviteStatus?: 'pending_invite' | 'active' | 'suspended' | 'revoked';
  canViewFinancialDetails?: boolean;
  canEditPayments?: boolean;
  lastActivityAt?: string;
  userId: string;
  studentId?: string;
  studentNumber?: number;
  fullName: string;
  role: 'public' | 'student' | 'supervisor' | 'admin';
  isVerifiedRole: boolean;
  roleVerifiedByAdmin: boolean;
  welcomeSentAt?: string;
  status: 'active' | 'unsubscribed' | 'blocked_by_user';
  subscribedAt: string;
  updatedAt: string;
  autoSubscribedViaStart: boolean;
}

interface InMemoryLinkToken {
  token: string;
  userId: string;
  fullName: string;
  role: 'student' | 'supervisor' | 'admin';
  invitedUsername?: string;
  canViewFinancialDetails?: boolean;
  canEditPayments?: boolean;
  studentId?: string;
  studentNumber?: number;
  createdAt: string;
  expiresAt: string;
  used: boolean;
  usedByChatId?: string;
  usedAt?: string;
}

const memorySubs = new Map<string, InMemoryAutoSubscriber>();
const memoryTokens = new Map<string, InMemoryLinkToken>();
const processedUpdateIds = new Set<number>();
const deliveredAnnouncementChats = new Map<string, Set<string>>();
let lastUpdateOffset = 0;
let cachedBotUsername = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();

let cachedAnnouncements = [
  {
    id: 'ann-2027-general-1',
    title: 'انطلاق التحضيرات الرسمية لحفل تخرج دفعة التمريض 2027 🎓🩺',
    content:
      'نرحب بجميع زملائنا وضيوفنا في البوابة الرقمية لتنظيم شؤون تخرج دفعة التمريض 2027. يمكنكم متابعة العد التنازلي لحفلة السكراب (12/12/2026)، معرض الصور، ومكتبة أغاني التخرج.',
    publishDate: '2026-10-28',
    publishTime: '10:00',
    audienceType: 'general',
  },
];

const DEFAULT_SITE_URL = (
  process.env.URL ||
  process.env.APP_URL ||
  'https://ais-pre-pm3yp2vmrk72cahxodxeok-707371680970.europe-west1.run.app'
).replace(/\/$/, '');

function getBotInteractiveInlineKeyboard(siteUrl = DEFAULT_SITE_URL) {
  return {
    inline_keyboard: [
      [
        { text: '📢 آخر الإعلانات', callback_data: 'bot_latest_news' },
        { text: '📅 مواعيد الحفلات', callback_data: 'bot_events_schedule' },
      ],
      [
        { text: '🎵 أغاني التخرج', callback_data: 'bot_graduation_songs' },
        { text: '📸 معرض الصور', callback_data: 'bot_photo_gallery' },
      ],
      [
        { text: '🌐 زيارة الموقع', url: siteUrl },
        { text: '🔕 إيقاف الإشعارات', callback_data: 'bot_stop_notifications' },
      ],
    ],
  };
}

function buildOfficialWelcomeHtml(linkedNotice?: string): string {
  const baseWelcome =
    `🎓 <b>أهلاً وسهلاً بك في بوت تخرج دفعة التمريض 2027</b>\n\n` +
    `يسعدنا انضمامك إلينا ❤️\n\n` +
    `من هنا تصلك آخر أخبار وفعاليات التخرج:\n\n` +
    `📢 الإعلانات والتنويهات المهمة\n` +
    `📅 مواعيد الحفلات والفعاليات\n` +
    `🎵 أغاني التخرج\n` +
    `📸 أخبار معرض الصور\n\n` +
    `نتمنى لكم رحلة تخرج مليئة بالنجاح والذكريات الجميلة.\n\n` +
    `🎓 <b>تخرج طلاب معهد التمريض 2027</b>`;
  return linkedNotice ? `${baseWelcome}\n\n${linkedNotice}` : baseWelcome;
}

function buildLatestAnnouncementsHtml(subscriber?: InMemoryAutoSubscriber): string {
  const allowed = new Set<string>(['general']);
  if (subscriber?.isVerifiedRole && subscriber.role === 'student') {
    allowed.add('students');
  } else if (
    subscriber?.roleVerifiedByAdmin &&
    (subscriber.role === 'supervisor' || subscriber.role === 'admin')
  ) {
    allowed.add('students');
    allowed.add('supervisors');
  }
  const visible = cachedAnnouncements
    .filter((a) => allowed.has(a.audienceType || 'general'))
    .slice(0, 4);
  if (visible.length === 0) {
    return `📢 <b>آخر الإعلانات — تخرج دفعة التمريض 2027</b>\n\nلا توجد إعلانات منشورة حالياً.`;
  }
  return (
    `📢 <b>آخر الإعلانات المنشورة — تخرج دفعة التمريض 2027</b>\n\n` +
    visible
      .map(
        (a, i) =>
          `${i + 1}. 📌 <b>${a.title}</b>\n${a.content}\n📅 <i>${a.publishDate}</i>`
      )
      .join('\n\n━━━━━━━━━━━━━━\n\n')
  );
}

async function sendBotMessageOrPhoto(
  botToken: string,
  chatId: string,
  text: string,
  options?: { imageUrl?: string; replyMarkup?: Record<string, any> }
) {
  if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') return;
  const img = String(options?.imageUrl || '').trim();
  if (img.startsWith('https://') && text.length <= 1020) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          photo: img,
          caption: text,
          parse_mode: 'HTML',
          ...(options?.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
        }),
      });
      const d: any = await r.json();
      if (r.ok && d?.ok) return;
    } catch {
      // fallback to sendMessage
    }
  }
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        ...(options?.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
      }),
    });
  } catch {
    // ignore
  }
}

async function processIncomingUpdate(update: any, botToken: string) {
  if (!update) return;
  const uid = Number(update.update_id);
  if (uid && processedUpdateIds.has(uid)) return;
  if (uid) processedUpdateIds.add(uid);

  const coverImageUrl =
    (process.env.TELEGRAM_BOT_COVER_URL || '').trim() ||
    `${DEFAULT_SITE_URL}/assets/luxury-hero-scene.png`;

  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = String(cb.message?.chat?.id || cb.from?.id || '');
    const data = String(cb.data || '').trim();
    if (cb.id && botToken) {
      fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callback_query_id: cb.id }),
      }).catch(() => {});
    }
    if (!chatId) return;
    const existing = memorySubs.get(chatId);

    if (data === 'bot_latest_news') {
      await sendBotMessageOrPhoto(botToken, chatId, buildLatestAnnouncementsHtml(existing), {
        replyMarkup: getBotInteractiveInlineKeyboard(),
      });
    } else if (data === 'bot_events_schedule') {
      const html =
        `📅 <b>مواعيد الحفلات والفعاليات — تخرج دفعة التمريض 2027</b>\n\n` +
        `🩺 <b>1. فعالية حفلة السكراب:</b>\n` +
        `• التاريخ: السبت 12/12/2026 — الساعة 09:00 صباحاً\n` +
        `• المكان: مسرح تفاحة المصور — بغداد\n\n` +
        `🎓 <b>2. حفل التخرج الرسمي 2027:</b>\n` +
        `• يُعلن عن الموعد النهائي قريباً عبر الموقع الرسمي.`;
      await sendBotMessageOrPhoto(botToken, chatId, html, {
        replyMarkup: getBotInteractiveInlineKeyboard(),
      });
    } else if (data === 'bot_graduation_songs') {
      const html =
        `🎵 <b>مكتبة أغاني التخرج — دفعة التمريض 2027</b>\n\n` +
        `استمع إلى أغاني وأناشيد التخرج مباشرة عبر الموقع الرسمي 👇`;
      await sendBotMessageOrPhoto(botToken, chatId, html, {
        replyMarkup: {
          inline_keyboard: [
            [{ text: '🎵 فتح مكتبة أغاني التخرج', url: `${DEFAULT_SITE_URL}/#music` }],
          ],
        },
      });
    } else if (data === 'bot_photo_gallery') {
      const html =
        `📸 <b>معرض الصور والذكريات — دفعة التمريض 2027</b>\n\n` +
        `تصفح ألبومات صور حفلة السكراب وذكريات الدفعة واستوديو الذكاء الاصطناعي 👇`;
      await sendBotMessageOrPhoto(botToken, chatId, html, {
        replyMarkup: {
          inline_keyboard: [
            [{ text: '📸 فتح معرض الصور في الموقع', url: `${DEFAULT_SITE_URL}/#gallery` }],
          ],
        },
      });
    } else if (data === 'bot_stop_notifications') {
      if (existing) {
        existing.status = 'unsubscribed';
        existing.updatedAt = new Date().toISOString();
        memorySubs.set(chatId, existing);
      }
      await sendBotMessageOrPhoto(
        botToken,
        chatId,
        `🔕 <b>تم إيقاف الإشعارات مؤقتاً بنجاح.</b>\nأرسل /start في أي وقت لإعادة التفعيل.`
      );
    }
    return;
  }

  const message = update.message || update.edited_message;
  if (!message?.chat?.id) return;
  const chatId = String(message.chat.id);
  const text = String(message.text || '').trim();
  const firstName = message.from?.first_name || 'زميلنا العزيز';
  const lastName = message.from?.last_name || '';
  const username = message.from?.username || '';
  const fullName = `${firstName} ${lastName}`.trim() || username || `مشترك #${chatId.slice(-4)}`;
  const nowIso = new Date().toISOString();

  const existing = memorySubs.get(chatId);

  if (/^\/(stop|unsubscribe)/i.test(text)) {
    memorySubs.set(chatId, {
      id: existing?.id || `tg-sub-${chatId}`,
      chatId,
      telegramUsername: username || existing?.telegramUsername,
      telegramFirstName: firstName || existing?.telegramFirstName,
      telegramLastName: lastName || existing?.telegramLastName,
      userId: existing?.userId || `tg-public-${chatId}`,
      fullName: existing?.fullName || fullName,
      role: existing?.role || 'public',
      isVerifiedRole: Boolean(existing?.isVerifiedRole),
      roleVerifiedByAdmin: Boolean(existing?.roleVerifiedByAdmin),
      welcomeSentAt: existing?.welcomeSentAt,
      status: 'unsubscribed',
      subscribedAt: existing?.subscribedAt || nowIso,
      updatedAt: nowIso,
      autoSubscribedViaStart: existing ? existing.autoSubscribedViaStart : true,
    });
    await sendBotMessageOrPhoto(
      botToken,
      chatId,
      `🔕 <b>تم إيقاف اشتراكك في إشعارات تخرج دفعة التمريض 2027 بنجاح.</b>\nيمكنك إعادة التفعيل في أي وقت بإرسال: /start`
    );
    return;
  }

  if (/^\/news/i.test(text)) {
    await sendBotMessageOrPhoto(botToken, chatId, buildLatestAnnouncementsHtml(existing), {
      replyMarkup: getBotInteractiveInlineKeyboard(),
    });
    return;
  }

  if (/^\/help/i.test(text)) {
    const helpHtml =
      `🩺 <b>مساعدة بوت تخرج دفعة التمريض 2027</b>\n\n` +
      `• /start — بدء الاشتراك أو إعادة تفعيل الإشعارات\n` +
      `• /news — عرض آخر الإعلانات المنشورة\n` +
      `• /help — عرض المساعدة والأزرار التفاعلية\n` +
      `• /stop — إيقاف الإشعارات مؤقتاً\n\n` +
      `🔖 <b>معرف المحادثة (Chat ID):</b> <code>${chatId}</code>`;
    await sendBotMessageOrPhoto(botToken, chatId, helpHtml, {
      replyMarkup: getBotInteractiveInlineKeyboard(),
    });
    return;
  }

  const isStart = /^\/(start|subscribe)/i.test(text);
  const startArg = isStart ? text.replace(/^\/(start|subscribe)/i, '').trim() : '';
  const cleanIncomingUsername = (username || '').replace(/^@/, '').trim().toLowerCase();

  let linkedToken: InMemoryLinkToken | undefined;
  let tokenError = '';
  if (
    startArg &&
    (startArg.startsWith('LINK_') ||
      startArg.startsWith('SUP_') ||
      startArg.startsWith('NUR-'))
  ) {
    const tok = memoryTokens.get(startArg);
    if (!tok) {
      tokenError = 'رمز الربط غير صالح أو منتهي الصلاحية. اضغط «ربط حسابي بتيليجرام» في الموقع مجدداً.';
    } else if (tok.used && tok.usedByChatId !== chatId) {
      tokenError = 'تم استخدام رابط الربط هذا مسبقاً.';
    } else if (new Date(tok.expiresAt).getTime() < Date.now()) {
      tokenError = 'انتهت صلاحية رابط الربط المؤقت.';
    } else if (
      tok.invitedUsername &&
      cleanIncomingUsername &&
      tok.invitedUsername.toLowerCase() !== cleanIncomingUsername
    ) {
      tokenError = `رابط دعوة المشرف هذا مخصص للمعرف (@${tok.invitedUsername}) فقط.`;
    } else {
      tok.used = true;
      tok.usedByChatId = chatId;
      tok.usedAt = nowIso;
      memoryTokens.set(startArg, tok);
      linkedToken = tok;
    }
  }

  if (!linkedToken && cleanIncomingUsername) {
    for (const [k, tok] of memoryTokens.entries()) {
      if (
        k.startsWith('SUP_') &&
        !tok.used &&
        tok.invitedUsername &&
        tok.invitedUsername.toLowerCase() === cleanIncomingUsername &&
        new Date(tok.expiresAt).getTime() > Date.now()
      ) {
        tok.used = true;
        tok.usedByChatId = chatId;
        tok.usedAt = nowIso;
        memoryTokens.set(k, tok);
        linkedToken = tok;
        break;
      }
    }
  }

  const resolvedRole: 'public' | 'student' | 'supervisor' | 'admin' = linkedToken
    ? linkedToken.role
    : existing?.isVerifiedRole
    ? existing.role
    : 'public';
  const isVerifiedRole = Boolean(linkedToken || existing?.isVerifiedRole);
  const roleVerifiedByAdmin = Boolean(
    linkedToken
      ? linkedToken.role === 'supervisor' || linkedToken.role === 'admin'
      : existing?.roleVerifiedByAdmin
  );

  const subRecord: InMemoryAutoSubscriber = {
    id: existing?.id || `tg-sub-${chatId}`,
    chatId,
    telegramUsername: username || existing?.telegramUsername,
    telegramFirstName: firstName || existing?.telegramFirstName,
    telegramLastName: lastName || existing?.telegramLastName,
    invitedUsername: linkedToken?.invitedUsername || existing?.invitedUsername,
    inviteToken: linkedToken?.token || existing?.inviteToken,
    inviteStatus: 'active',
    canViewFinancialDetails:
      linkedToken?.canViewFinancialDetails !== undefined
        ? Boolean(linkedToken.canViewFinancialDetails)
        : Boolean(existing?.canViewFinancialDetails),
    canEditPayments:
      linkedToken?.canEditPayments !== undefined
        ? Boolean(linkedToken.canEditPayments)
        : Boolean(existing?.canEditPayments),
    lastActivityAt: nowIso,
    userId: linkedToken?.userId || existing?.userId || `tg-public-${chatId}`,
    studentId: linkedToken?.studentId || existing?.studentId,
    studentNumber: linkedToken?.studentNumber || existing?.studentNumber,
    fullName: linkedToken?.fullName || existing?.fullName || fullName,
    role: resolvedRole,
    isVerifiedRole,
    roleVerifiedByAdmin,
    welcomeSentAt: nowIso,
    status: 'active',
    subscribedAt: existing?.subscribedAt || nowIso,
    updatedAt: nowIso,
    autoSubscribedViaStart: linkedToken ? false : existing ? existing.autoSubscribedViaStart : true,
  };
  memorySubs.set(chatId, subRecord);

  let notice = '';
  if (linkedToken) {
    notice = `✅ <b>تم ربط حسابك بالموقع بنجاح:</b> ${linkedToken.fullName}`;
  } else if (tokenError) {
    notice = `⚠️ ${tokenError}`;
  }

  if (isStart || !existing || existing.status !== 'active') {
    await sendBotMessageOrPhoto(botToken, chatId, buildOfficialWelcomeHtml(notice), {
      imageUrl: coverImageUrl,
      replyMarkup: getBotInteractiveInlineKeyboard(),
    });
  }
}

export const handler = async (event: any) => {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const path = String(event.path || '');

  const corsHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Bot-Api-Secret-Token',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: '' };
  }

  let body: any = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    body = {};
  }

  if(path.endsWith('/webhook')||path.endsWith('/telegram-webhook')){
    if(!expectedSecret)return {statusCode:503,body:'{}'};
  }else{
    const actor=await authorize(event.headers?.authorization||event.headers?.Authorization,path.endsWith('/create-link-token')?'user':'owner');
    if(!actor)return {statusCode:403,body:'{}'};
    body={...body,...actor};
  }

  // POST /api/telegram/create-link-token
  if (event.httpMethod === 'POST' && path.endsWith('/create-link-token')) {
    const userId = String(body.userId || '').trim();
    const fullName = String(body.fullName || 'مستخدم المنصة').trim();
    const role: 'student' | 'supervisor' | 'admin' =
      body.role === 'admin' ? 'admin' : body.role === 'supervisor' ? 'supervisor' : 'student';

    if (!userId) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ ok: false, message: 'يرجى تسجيل الدخول أولاً.' }),
      };
    }

    if (!cachedBotUsername && botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
      try {
        const meRes: any = await fetch(`https://api.telegram.org/bot${botToken}/getMe`).then((r) =>
          r.json()
        );
        if (meRes?.ok && meRes?.result?.username) {
          cachedBotUsername = String(meRes.result.username).trim();
        }
      } catch {
        // ignore
      }
    }

    const randomHex = Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    const token = `LINK_${randomHex}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 60 * 1000);
    memoryTokens.set(token, {
      token,
      userId,
      fullName,
      role,
      studentId: body.studentId ? String(body.studentId) : undefined,
      studentNumber: body.studentNumber ? Number(body.studentNumber) : undefined,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      used: false,
    });

    const botUsername = cachedBotUsername || 'Nursing2027GradBot';
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        ok: true,
        token,
        botUsername: cachedBotUsername || undefined,
        deepLinkUrl: `https://t.me/${botUsername}?start=${token}`,
        expiresAt: expires.toISOString(),
      }),
    };
  }

  // POST /api/telegram/supervisor-invite
  if (event.httpMethod === 'POST' && path.endsWith('/supervisor-invite')) {
    const cleanUsername = String(body.username || '').replace(/^@/, '').trim();
    const displayName = String(body.fullName || '').trim() || `المشرف @${cleanUsername}`;
    const canViewFinancialDetails = Boolean(body.canViewFinancialDetails);
    const canEditPayments = Boolean(body.canEditPayments);

    if (!cleanUsername || cleanUsername.length < 3) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          ok: false,
          message: 'يرجى إدخال معرف مشرف Telegram صالح يبدأ بـ @.',
        }),
      };
    }

    const randomHex = Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    const token = `SUP_${randomHex}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    memoryTokens.set(token, {
      token,
      userId: `sup-invite-${cleanUsername.toLowerCase()}`,
      fullName: displayName,
      role: 'supervisor',
      invitedUsername: cleanUsername,
      canViewFinancialDetails,
      canEditPayments,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      used: false,
    });

    const botUsername = cachedBotUsername || 'Nursing2027GradBot';
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        ok: true,
        token,
        invitedUsername: cleanUsername,
        fullName: displayName,
        canViewFinancialDetails,
        canEditPayments,
        botUsername: cachedBotUsername || undefined,
        deepLinkUrl: `https://t.me/${botUsername}?start=${token}`,
        expiresAt: expires.toISOString(),
      }),
    };
  }

  // POST /api/telegram/send-financial-report
  if (event.httpMethod === 'POST' && path.endsWith('/send-financial-report')) {
    const {
      reportMode = 'detailed',
      detailedText = '',
      summaryText = '',
      recipients = [],
    } = body;

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          ok: false,
          sentCount: 0,
          failedCount: Array.isArray(recipients) ? recipients.length : 0,
          results: [],
          message: 'TELEGRAM_BOT_TOKEN غير مضاف في إعدادات البيئة.',
        }),
      };
    }

    let sentCount = 0;
    let failedCount = 0;
    const results: any[] = [];

    for (const rec of Array.isArray(recipients) ? recipients : []) {
      const cid = String(rec?.chatId || '').trim();
      const fullName = String(rec?.fullName || 'مشرف').trim();
      const role = String(rec?.role || '').trim();
      const isVerifiedSupervisor = Boolean(rec?.isVerifiedSupervisor);
      const canViewFinancialDetails = Boolean(rec?.canViewFinancialDetails);

      if (
        !cid ||
        !/^-?\d{5,15}$/.test(cid) ||
        !isVerifiedSupervisor ||
        (role !== 'supervisor' && role !== 'admin')
      ) {
        failedCount++;
        results.push({
          chatId: cid,
          fullName,
          deliveredMode: 'summary_only',
          ok: false,
        });
        continue;
      }

      const effectiveMode: 'detailed' | 'summary_only' =
        reportMode === 'detailed' && canViewFinancialDetails ? 'detailed' : 'summary_only';
      const textToSend =
        effectiveMode === 'detailed'
          ? String(detailedText || summaryText).trim()
          : String(summaryText).trim();

      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: cid,
            text: textToSend,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: '📊 فتح مركز الإدارة المالية والمشرفين', url: `${DEFAULT_SITE_URL}/#admin_dashboard` }],
              ],
            },
          }),
        });
        const d: any = await tgRes.json();
        if (tgRes.ok && d?.ok) {
          sentCount++;
          results.push({ chatId: cid, fullName, deliveredMode: effectiveMode, ok: true });
        } else {
          failedCount++;
          results.push({ chatId: cid, fullName, deliveredMode: effectiveMode, ok: false });
        }
      } catch {
        failedCount++;
        results.push({ chatId: cid, fullName, deliveredMode: effectiveMode, ok: false });
      }
    }

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        ok: sentCount > 0,
        sentCount,
        failedCount,
        results,
        message: `تم إرسال التقرير المالي إلى (${sentCount}) مشرف مفعّل.`,
      }),
    };
  }

  // POST /api/telegram/sync-announcements
  if (event.httpMethod === 'POST' && path.endsWith('/sync-announcements')) {
    if (Array.isArray(body.announcements) && body.announcements.length > 0) {
      cachedAnnouncements = body.announcements.slice(0, 20);
    }
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ ok: true, count: cachedAnnouncements.length }),
    };
  }

  // 1. GET /api/telegram/status
  if (event.httpMethod === 'GET' && path.endsWith('/status')) {
    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          configured: false,
          hasSecretToken: Boolean(expectedSecret),
          autoSubscribersCount: memorySubs.size,
          messageArabic:
            'لم يتم ضبط متغير البيئة TELEGRAM_BOT_TOKEN في إعدادات الخادم بعد.',
        }),
      };
    }

    try {
      const [meRes, whRes] = await Promise.all([
        fetch(`https://api.telegram.org/bot${botToken}/getMe`).then((r) => r.json()),
        fetch(`https://api.telegram.org/bot${botToken}/getWebhookInfo`).then((r) =>
          r.json()
        ),
      ]);
      if (meRes?.result?.username) {
        cachedBotUsername = String(meRes.result.username).trim();
      }
      const webhookUrl = whRes?.result?.url || '';
      if (!webhookUrl) {
        try {
          const updRes = await fetch(
            `https://api.telegram.org/bot${botToken}/getUpdates?offset=${lastUpdateOffset + 1}&limit=50`
          ).then((r) => r.json());
          if (updRes?.ok && Array.isArray(updRes.result)) {
            for (const upd of updRes.result) {
              if (upd.update_id > lastUpdateOffset) {
                lastUpdateOffset = upd.update_id;
              }
              await processIncomingUpdate(upd, botToken);
            }
          }
        } catch {
          // ignore
        }
      }

      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          configured: Boolean(meRes?.ok),
          botUsername: meRes?.result?.username || '',
          botFirstName: meRes?.result?.first_name || 'بوت دفعة التمريض 2027',
          webhookUrl,
          pendingUpdateCount: whRes?.result?.pending_update_count || 0,
          hasSecretToken: Boolean(expectedSecret),
          autoSubscribersCount: memorySubs.size,
          subscribers: Array.from(memorySubs.values()),
          messageArabic: meRes?.ok
            ? `البوت متصل بنجاح (@${meRes.result?.username || ''}).`
            : 'توكن البوت غير صالح.',
        }),
      };
    } catch (e: any) {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          configured: true,
          hasSecretToken: Boolean(expectedSecret),
          autoSubscribersCount: memorySubs.size,
          messageArabic: `تم العثور على التوكن: ${e?.message || ''}`,
        }),
      };
    }
  }

  // 1b. GET /api/telegram/subscribers
  if (event.httpMethod === 'GET' && path.endsWith('/subscribers')) {
    if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
      try {
        const whRes = await fetch(
          `https://api.telegram.org/bot${botToken}/getWebhookInfo`
        ).then((r) => r.json());
        if (!whRes?.result?.url) {
          const updRes = await fetch(
            `https://api.telegram.org/bot${botToken}/getUpdates?offset=${lastUpdateOffset + 1}&limit=50`
          ).then((r) => r.json());
          if (updRes?.ok && Array.isArray(updRes.result)) {
            for (const upd of updRes.result) {
              if (upd.update_id > lastUpdateOffset) {
                lastUpdateOffset = upd.update_id;
              }
              await processIncomingUpdate(upd, botToken);
            }
          }
        }
      } catch {
        // ignore
      }
    }
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        ok: true,
        subscribers: Array.from(memorySubs.values()),
      }),
    };
  }

  // 2. POST /api/telegram/set-webhook
  if (event.httpMethod === 'POST' && path.endsWith('/set-webhook')) {
    const cleanUrl = String(body.webhookUrl || '').trim();
    if (!botToken || !cleanUrl.startsWith('https://')) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          ok: false,
          message: 'تأكد من وجود TELEGRAM_BOT_TOKEN وأن رابط الـ Webhook يبدأ بـ https://',
        }),
      };
    }

    const payload: Record<string, any> = {
      url: cleanUrl,
      allowed_updates: ['message', 'callback_query'],
    };
    if (expectedSecret) payload.secret_token = expectedSecret;

    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data: any = await tgRes.json();
    return {
      statusCode: data?.ok ? 200 : 400,
      headers: corsHeaders,
      body: JSON.stringify({
        ok: Boolean(data?.ok),
        message: data?.ok
          ? `تم تفعيل Webhook بنجاح على ${cleanUrl}`
          : data?.description || 'فشل ضبط Webhook',
      }),
    };
  }

  // 3. POST /api/telegram/send
  if (event.httpMethod === 'POST' && path.endsWith('/send')) {
    const {
      chatIds = [],
      text = '',
      parseMode = 'HTML',
      imageUrl = '',
      linkUrl = '',
      linkLabel = '🔗 فتح الإعلان في الموقع الرسمي',
      announcementId = '',
      isRetry = false,
    } = body;

    const rawChatIds: string[] = Array.from(
      new Set(
        (Array.isArray(chatIds) ? chatIds : [])
          .map((c: any) => String(c).trim())
          .filter(Boolean)
      )
    );

    const cleanAnnId = String(announcementId || '').trim();
    const alreadySet = cleanAnnId
      ? deliveredAnnouncementChats.get(cleanAnnId) || new Set<string>()
      : new Set<string>();
    const uniqueChatIds =
      cleanAnnId && !isRetry
        ? rawChatIds.filter((c) => !alreadySet.has(c))
        : rawChatIds;

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          ok: false,
          sentCount: 0,
          failedCount: rawChatIds.length,
          successfulChatIds: [],
          failedChatIds: rawChatIds,
          blockedChatIds: [],
          message: 'TELEGRAM_BOT_TOKEN غير مضاف في إعدادات البيئة.',
        }),
      };
    }

    let sentCount = 0;
    let failedCount = 0;
    const successfulChatIds: string[] = [];
    const failedChatIds: string[] = [];
    const blockedChatIds: string[] = [];

    const cleanLinkUrl = String(linkUrl || '').trim() || DEFAULT_SITE_URL;
    const cleanImageUrl = String(imageUrl || '').trim();
    const replyMarkup = {
      inline_keyboard: [
        [{ text: linkLabel, url: cleanLinkUrl }],
        [{ text: '🌐 زيارة موقع تخرج التمريض 2027', url: DEFAULT_SITE_URL }],
      ],
    };

    for (const cid of uniqueChatIds) {
      try {
        let tgRes: Response;
        let data: any;

        if (cleanImageUrl && /^https?:\/\//i.test(cleanImageUrl) && text.length <= 1000) {
          tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: cid,
              photo: cleanImageUrl,
              caption: text,
              parse_mode: parseMode,
              reply_markup: replyMarkup,
            }),
          });
          data = await tgRes.json();
          if (!tgRes.ok || !data?.ok) {
            tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: cid,
                text: `${text}\n\n🖼️ <a href="${cleanImageUrl}">عرض الصورة المرفقة</a>`,
                parse_mode: parseMode,
                disable_web_page_preview: false,
                reply_markup: replyMarkup,
              }),
            });
            data = await tgRes.json();
          }
        } else {
          tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: cid,
              text,
              parse_mode: parseMode,
              disable_web_page_preview: !cleanLinkUrl,
              reply_markup: replyMarkup,
            }),
          });
          data = await tgRes.json();
        }

        if (tgRes.ok && data?.ok) {
          sentCount++;
          successfulChatIds.push(cid);
          if (cleanAnnId) alreadySet.add(cid);
        } else {
          failedCount++;
          failedChatIds.push(cid);
          if (tgRes.status === 403 || String(data?.description || '').includes('blocked')) {
            blockedChatIds.push(cid);
          }
        }
      } catch {
        failedCount++;
        failedChatIds.push(cid);
      }
    }

    if (cleanAnnId && successfulChatIds.length > 0) {
      deliveredAnnouncementChats.set(cleanAnnId, alreadySet);
    }

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        ok: sentCount > 0,
        sentCount,
        failedCount,
        successfulChatIds,
        failedChatIds,
        blockedChatIds,
        message: `تم الإرسال إلى (${sentCount}) مشترك.`,
      }),
    };
  }

  // 4. POST /api/telegram/webhook (Incoming updates from Telegram servers)
  if (expectedSecret) {
    const headerSecret =
      event.headers?.['x-telegram-bot-api-secret-token'] ||
      event.headers?.['X-Telegram-Bot-Api-Secret-Token'] ||
      '';
    if (headerSecret !== expectedSecret) {
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ ok: false, error: 'Unauthorized webhook secret' }),
      };
    }
  }

  await processIncomingUpdate(body, botToken);

  return {
    statusCode: 200,
    headers: corsHeaders,
    body: JSON.stringify({ ok: true }),
  };
};

