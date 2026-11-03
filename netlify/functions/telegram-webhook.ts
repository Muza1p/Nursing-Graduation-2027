/**
 * Netlify Serverless Function for Telegram Bot Webhook & Dispatch
 * Allows the Nursing Graduation 2027 platform to run Telegram Bot Webhooks,
 * Automatic /start Subscriptions, and Batched Notifications seamlessly on Netlify Production as well as Express Server.
 */

interface InMemoryAutoSubscriber {
  chatId: string;
  telegramUsername?: string;
  telegramFirstName?: string;
  telegramLastName?: string;
  fullName: string;
  status: 'active' | 'unsubscribed' | 'blocked_by_user';
  subscribedAt: string;
  updatedAt: string;
  autoSubscribedViaStart: boolean;
}

const memorySubs = new Map<string, InMemoryAutoSubscriber>();
let lastUpdateOffset = 0;

async function processIncomingMessageUpdate(message: any, botToken: string) {
  if (!message?.chat?.id) return;
  const chatId = String(message.chat.id);
  const text = String(message.text || '').trim();
  const firstName = message.from?.first_name || 'زميلنا العزيز';
  const lastName = message.from?.last_name || '';
  const username = message.from?.username || '';
  const fullName = `${firstName} ${lastName}`.trim() || username || `مشترك #${chatId.slice(-4)}`;
  const nowIso = new Date().toISOString();

  const isStopCommand = /^\/(stop|unsubscribe)/i.test(text);
  const existing = memorySubs.get(chatId);

  if (isStopCommand) {
    memorySubs.set(chatId, {
      chatId,
      telegramUsername: username || existing?.telegramUsername,
      telegramFirstName: firstName || existing?.telegramFirstName,
      telegramLastName: lastName || existing?.telegramLastName,
      fullName: existing?.fullName || fullName,
      status: 'unsubscribed',
      subscribedAt: existing?.subscribedAt || nowIso,
      updatedAt: nowIso,
      autoSubscribedViaStart: true,
    });
  } else {
    memorySubs.set(chatId, {
      chatId,
      telegramUsername: username || existing?.telegramUsername,
      telegramFirstName: firstName || existing?.telegramFirstName,
      telegramLastName: lastName || existing?.telegramLastName,
      fullName: existing?.fullName || fullName,
      status: 'active',
      subscribedAt: existing?.subscribedAt || nowIso,
      updatedAt: nowIso,
      autoSubscribedViaStart: true,
    });
  }

  if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') return;

  let replyText = '';
  if (isStopCommand) {
    replyText =
      `تم إيقاف اشتراكك في إشعارات <b>تخرج دفعة التمريض 2027</b> بنجاح 🔕\n\n` +
      `يمكنك إعادة تفعيل الإشعارات في أي وقت بإرسال الأمر:\n/start`;
  } else {
    replyText =
      `أهلاً وسهلاً بك يا <b>${firstName}</b> في البوت الرسمي لـ <b>تخرج دفعة التمريض 2027</b> 🩺🎓✨\n\n` +
      `✅ <b>تم تفعيل اشتراكك تلقائياً بنجاح!</b>\n` +
      `ستصلك هنا كافة الإعلانات الرسمية، تنبيهات حفلة السكراب، وتحديثات الدفعة فور صدورها دون الحاجة لإدخال أي رمز يدوي.\n\n` +
      `🔖 <b>معرف المحادثة الخاص بك (Chat ID):</b> <code>${chatId}</code>\n` +
      `🔕 لإيقاف الإشعارات في أي وقت أرسل: /stop`;
  }

  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: replyText,
        parse_mode: 'HTML',
      }),
    });
  } catch {
    // ignore reply error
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
              const msg = upd.message || upd.edited_message;
              if (msg?.chat?.id) {
                await processIncomingMessageUpdate(msg, botToken);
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
          configured: Boolean(meRes?.ok),
          botUsername: meRes?.result?.username || '',
          botFirstName: meRes?.result?.first_name || 'بوت دفعة التمريض 2027',
          webhookUrl,
          pendingUpdateCount: whRes?.result?.pending_update_count || 0,
          hasSecretToken: Boolean(expectedSecret),
          autoSubscribersCount: memorySubs.size,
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
              const msg = upd.message || upd.edited_message;
              if (msg?.chat?.id) {
                await processIncomingMessageUpdate(msg, botToken);
              }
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

  let body: any = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    body = {};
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
      linkLabel = '🔗 فتح الرابط المرفق',
    } = body;

    const uniqueChatIds: string[] = Array.from(
      new Set(
        (Array.isArray(chatIds) ? chatIds : [])
          .map((c: any) => String(c).trim())
          .filter(Boolean)
      )
    );

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          ok: false,
          sentCount: 0,
          failedCount: uniqueChatIds.length,
          successfulChatIds: [],
          failedChatIds: uniqueChatIds,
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

    const cleanLinkUrl = String(linkUrl || '').trim();
    const cleanImageUrl = String(imageUrl || '').trim();
    const replyMarkup =
      cleanLinkUrl && /^https?:\/\//i.test(cleanLinkUrl)
        ? {
            inline_keyboard: [[{ text: linkLabel, url: cleanLinkUrl }]],
          }
        : undefined;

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
              ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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
                ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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
              ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
            }),
          });
          data = await tgRes.json();
        }

        if (tgRes.ok && data?.ok) {
          sentCount++;
          successfulChatIds.push(cid);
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

  const message = body.message || body.edited_message;
  if (message?.chat?.id) {
    await processIncomingMessageUpdate(message, botToken);
  }

  return {
    statusCode: 200,
    headers: corsHeaders,
    body: JSON.stringify({ ok: true }),
  };
};
