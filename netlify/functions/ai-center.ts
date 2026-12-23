import {authorize} from '../../src/server/access';
import {
  getAICenterHealthAndStatus,
  normalizeBackendRole,
  executeFreeAIRequest,
  deterministicParseStudentListForPreview,
  generateAnnouncementDraft,
  verifyAssistantPermission,
  AIAssistantId,
  AIProviderId,
} from '../../src/server/aiCenterEngine';

export const handler = async (event: any) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '{}' };
  }

  const rawPath = String(event.path || '');
  const actor=await authorize(event.headers?.authorization||event.headers?.Authorization,'staff');
  if(!actor||(!actor.canViewFinances&&rawPath.endsWith('/analyze-financials')))return {statusCode:403,headers,body:JSON.stringify({ok:false,message:'غير مخوّل'})};
  let body;
  try {body={...JSON.parse(event.body||'{}'),...actor}}catch{return {statusCode:400,headers,body:'{}'}}

  try {
    // 1. GET /api/ai-center/status
    if (event.httpMethod === 'GET' && rawPath.endsWith('/status')) {
      const ping = String(event.queryStringParameters?.ping || '').toLowerCase() === 'true';
      const status = await getAICenterHealthAndStatus(ping);
      return { statusCode: 200, headers, body: JSON.stringify(status) };
    }

    // 2. POST /api/ai-center/chat
    if (event.httpMethod === 'POST' && rawPath.endsWith('/chat')) {
      const verifiedRole = normalizeBackendRole(
        body.userRole,
        body.isSuperAdmin,
        body.isModerator
      );
      if (verifiedRole === 'student' || verifiedRole === 'guest') {
        return {
          statusCode: 403,
          headers,
          body: JSON.stringify({
            ok: false,
            errorCode: 'FORBIDDEN_STUDENT_OR_GUEST',
            replyText:
              'عذراً، مركز الذكاء الاصطناعي الإداري مخصص للمشرفين وإدارة الدفعة فقط ولا يُسمح للطلاب أو الزوار بالوصول إليه.',
          }),
        };
      }

      const result = await executeFreeAIRequest({
        userId: String(body.userId || 'anonymous'),
        role: verifiedRole,
        canViewFinances: Boolean(body.canViewFinances),
        assistantId: (body.assistantId || 'admin_general') as AIAssistantId,
        preferredProvider: body.preferredProvider as AIProviderId | undefined,
        userPrompt: String(body.prompt || ''),
        anonymizedAggregates: body.anonymizedAggregates || {},
      });

      const statusCode =
        result.errorCode === 'FORBIDDEN_ROLE'
          ? 403
          : result.errorCode === 'RATE_LIMITED'
          ? 429
          : 200;
      return { statusCode, headers, body: JSON.stringify(result) };
    }

    // 3. POST /api/ai-center/parse-students
    if (event.httpMethod === 'POST' && rawPath.endsWith('/parse-students')) {
      const verifiedRole = normalizeBackendRole(
        body.userRole,
        body.isSuperAdmin,
        body.isModerator
      );
      const perm = verifyAssistantPermission({
        role: verifiedRole,
        assistantId: 'student_import',
      });
      if (!perm.allowed) {
        return {
          statusCode: 403,
          headers,
          body: JSON.stringify({
            ok: false,
            errorCode: 'FORBIDDEN_ROLE',
            message: perm.reasonArabic,
          }),
        };
      }

      const parsed = deterministicParseStudentListForPreview(
        String(body.rawListText || ''),
        Array.isArray(body.existingNormalizedNames) ? body.existingNormalizedNames : [],
        Number(body.defaultTotalFeeIQD) || 35000
      );
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          ok: true,
          previewOnly: true,
          ...parsed,
        }),
      };
    }

    // 4. POST /api/ai-center/draft-announcement
    if (event.httpMethod === 'POST' && rawPath.endsWith('/draft-announcement')) {
      const verifiedRole = normalizeBackendRole(
        body.userRole,
        body.isSuperAdmin,
        body.isModerator
      );
      const result = await generateAnnouncementDraft({
        userId: String(body.userId || 'admin'),
        role: verifiedRole,
        preferredProvider: body.preferredProvider as AIProviderId | undefined,
        title: String(body.title || ''),
        tone: body.tone || 'friendly_iraqi',
        length: body.length || 'medium',
        audience: body.audience || 'general',
        mainMessage: String(body.mainMessage || ''),
        anonymizedAggregates: body.anonymizedAggregates || {},
      });
      return {
        statusCode: result.ok ? 200 : 403,
        headers,
        body: JSON.stringify(result),
      };
    }

    // 5. POST /api/ai-center/analyze-financials
    if (event.httpMethod === 'POST' && rawPath.endsWith('/analyze-financials')) {
      const verifiedRole = normalizeBackendRole(
        body.userRole,
        body.isSuperAdmin,
        body.isModerator
      );
      const focusPrompt =
        String(body.customFocusQuestion || '').trim() ||
        'حلّل الموقف المالي الموثق لحفلة السكراب وحفلة التخرج الرسمية، وقارن بينهما، ووضح المبالغ المستلمة والمتبقية ومقبوضات اليوم والأسبوع والشهر وتنبيهات التطابق المحاسبي.';

      const result = await executeFreeAIRequest({
        userId: String(body.userId || 'admin'),
        role: verifiedRole,
        canViewFinances: Boolean(body.canViewFinances),
        assistantId: 'smart_financial',
        preferredProvider: body.preferredProvider as AIProviderId | undefined,
        userPrompt: focusPrompt,
        anonymizedAggregates: body.anonymizedAggregates || {},
      });

      return {
        statusCode: result.errorCode === 'FORBIDDEN_ROLE' ? 403 : 200,
        headers,
        body: JSON.stringify(result),
      };
    }

    // 6. POST /api/ai-center/admin-summary
    if (event.httpMethod === 'POST' && rawPath.endsWith('/admin-summary')) {
      const verifiedRole = normalizeBackendRole(
        body.userRole,
        body.isSuperAdmin,
        body.isModerator
      );
      const reportPeriod = body.reportPeriod || 'daily';
      const assistantId: AIAssistantId =
        reportPeriod === 'supervisor_brief' ? 'supervisor_assistant' : 'reporting_assistant';

      const periodPrompt =
        reportPeriod === 'supervisor_brief'
          ? 'قدّم ملخصاً واضحاً للمشرف يشرح مسؤولياته المعتمدة، المهام المفتوحة، وإعلانات المشرفين الداخلية.'
          : reportPeriod === 'monthly'
          ? 'أعدّ تقريراً شهرياً شاملاً (آخر 30 يوماً) يوضح مقبوضات حفلة السكراب، الحفلة الرسمية، الطلاب المضافين، ونشاط المشرفين والإعلانات.'
          : reportPeriod === 'weekly'
          ? 'أعدّ تقريراً أسبوعياً (آخر 7 أيام) يوضح المبالغ المضافة، الطلاب الجدد، والعمليات الإدارية.'
          : 'أعدّ ملخصاً يومياً شاملاً لنشاط اليوم، المبالغ المضافة اليوم، المهام المعلقة، وحالة تسديد الدفعة.';

      const result = await executeFreeAIRequest({
        userId: String(body.userId || 'admin'),
        role: verifiedRole,
        canViewFinances: Boolean(body.canViewFinances),
        assistantId,
        preferredProvider: body.preferredProvider as AIProviderId | undefined,
        userPrompt: periodPrompt,
        anonymizedAggregates: body.anonymizedAggregates || {},
      });

      return {
        statusCode: result.errorCode === 'FORBIDDEN_ROLE' ? 403 : 200,
        headers,
        body: JSON.stringify(result),
      };
    }

    return {
      statusCode: 404,
      headers,
      body: JSON.stringify({ error: 'Endpoint not found' }),
    };
  } catch (err: any) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        ok: false,
        error: err?.message || 'Internal Server Error',
      }),
    };
  }
};
