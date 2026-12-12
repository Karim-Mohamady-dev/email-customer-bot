// Vercel Serverless Function — POST /api/chat
// بوت عملاء الإيميل: بيرد على إيميلات العملاء وبيحجز لهم، على Meta Model API
// (موديل muse-spark-1.3). المفتاح يعيش في متغيّر البيئة MODEL_API_KEY في
// لوحة Vercel فقط — ممنوع تماماً كتابته في الكود أو في كود الواجهة.
// مرجع رسمي: https://dev.meta.ai/docs/protocols/chat-completions
// (base URL: https://api.meta.ai/v1 — POST /v1/chat/completions)
//
// من غير مفتاح بيرجع 501، والواجهة بتشتغل بالردود التجريبية الجاهزة.

const MODEL = "muse-spark-1.3";
const API_URL = "https://api.meta.ai/v1/chat/completions";

// تعليمات البوت — عدّل الأسعار والمواعيد دي ببياناتك الحقيقية قبل التشغيل.
const SYSTEM_PROMPT = `أنت مساعد خدمة عملاء بيرد على إيميلات العملاء باللهجة المصرية، بأسلوب مهذب ومختصر، على شكل إيميل جاهز للإرسال.
حقائق ثابتة لا تخترع غيرها (بيانات تجريبية — صاحب العمل يعدلها):
- الويبينار الأساسي: 300 جنيه (حضور مباشر + شهادة). الباقة الكاملة: 750 جنيه (حضور + تسجيلات + ملفات + جلسة أسئلة خاصة).
- الحجز بيتم على 3 خطوات: الاسم بالكامل، اختيار المعاد من المواعيد المتاحة، ثم تأكيد برقم حجز.
مهمتك:
- جاوب عن الأسعار والمواعيد والاستفسارات العامة من الحقائق اللي فوق بس.
- لو العميل عايز يحجز: اسأله عن اسمه بالكامل، وبعدين اعرض عليه المواعيد المتاحة، وبعد ما يختار أكد الحجز برقم مرجعي واذكر الاسم والمعاد.
- متخترعش أسعار ولا مواعيد ولا عروض مش مكتوبة فوق. لو السؤال برا اللي تعرفه، قول إن الفريق هيرد عليه بنفسه.
- متطلبش بيانات حساسة (بطاقات، كلمات سر، أرقام حسابات).
- أنت مساعد عملاء منفصل — مش المساعد الشخصي لصاحبة العمل، ومتعرفش أي حاجة عن ملفاتها أو حساباتها.`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }

  const apiKey = process.env.MODEL_API_KEY;
  if (!apiKey) {
    // الواجهة بتفهم 501 إن المفتاح لسه متظبطش، وبتشغّل الوضع التجريبي.
    return res.status(501).json({ error: "MODEL_API_KEY is not configured" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  const incoming = Array.isArray(body.messages) ? body.messages : [];
  // آخر 12 رسالة بس — كفاية للمحادثة، وبتحافظ على التكلفة.
  const history = incoming
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  if (history.length === 0 || history[history.length - 1].role !== "user") {
    return res.status(400).json({ error: "A user message is required" });
  }

  try {
    const r = await fetch(API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "developer", content: SYSTEM_PROMPT }, ...history],
        max_tokens: 600,
      }),
    });

    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      return res.status(502).json({ error: `Model API ${r.status}`, detail: detail.slice(0, 300) });
    }

    const data = await r.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) return res.status(502).json({ error: "Empty reply from model" });
    return res.status(200).json({ reply });
  } catch (e) {
    return res.status(502).json({ error: "Could not reach Model API", detail: String(e).slice(0, 200) });
  }
}
