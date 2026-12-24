import { useState, useEffect, useMemo } from 'react';
import { subjects, units } from './course';
import { normalize } from '../platform/core';
import { useApp } from '../context/AppContext';
import { ArrowLeft, ArrowRight, Search, Download } from 'lucide-react';
type Question = {
  page: number;
  q: string;
  ar?: string;
  options: string[];
  answer: number;
  explain: string;
  important: boolean;
  kind: string;
};
type Book = {
  pages: string[];
  questions: Question[];
  points: { page: number; text: string }[];
};
type Model = {
  words: Record<string, number[]>;
  docs: number[][];
  refs: [string, number][];
};
const books = subjects.filter((s) => s.pages);
async function read<T>(id: string): Promise<T> {
  const r = await fetch('/notes/' + id + '.json');
  if (!r.ok) throw Error();
  return r.json();
}
function rank(model: Model, query: string) {
  const words = Array.from(
    new Set(
      normalize(query)
        .split(/[^a-z0-9ء-ي]+/)
        .filter((w) => w.length > 2),
    ),
  );
  const v = Array(48).fill(0);
  for (const word of words) {
    const weights = model.words[word] || model.words[word.replace(/^ال/, '')];
    if (Array.isArray(weights)) weights.forEach((x, i) => (v[i] += x));
  }
  const length = Math.hypot(...v);
  if (!length) return [];
  return model.docs
    .map((row, i) => ({
      ref: model.refs[i],
      score: row.reduce((n, x, j) => n + x * v[j], 0) / (1000 * length),
    }))
    .filter((a) => a.score > 0.19)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
function shuffle(ns: number[]) {
  for (let i = ns.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ns[i], ns[j]] = [ns[j], ns[i]];
  }
  return ns;
}
export default function Study() {
  const { firebaseUser } = useApp();
  const [id, open] = useState(''),
    [page, turn] = useState(1),
    [book, set] = useState<Book>(),
    [mode, tab] = useState('home'),
    [note, say] = useState(''),
    [query, type] = useState(''),
    [model, train] = useState<Model>(),
    [unit, focus] = useState(-1);
  const [queue, start] = useState<number[]>([]),
    [pos, jump] = useState(0),
    [answers, mark] = useState<Record<number, number>>({});
  const [miss, remember] = useState<number[]>([]);
  const key = 'exam-v3:' + (firebaseUser?.uid || 'guest') + ':' + id;
  const subject = books.find((b) => b.id === id),
    pdf = '/notes/' + id + '.pdf';
  const hits = useMemo(
    () => (model && query.trim() ? rank(model, query) : []),
    [model, query],
  );
  useEffect(() => {
    read<Model>('index')
      .then(train)
      .catch(() => say('تعذر تحميل فهرس البحث. أعد فتح الدراسة بعد الاتصال.'));
  }, []);
  useEffect(() => {
    let live = true;
    set(undefined);
    say('');
    focus(-1);
    if (id) {
      read<Book>(id)
        .then((b) => {
          if (live) set(b);
        })
        .catch(() => say('تعذر فتح الملزمة. أعد المحاولة بعد الاتصال.'));
      try {
        remember(JSON.parse(localStorage.getItem(key) || '[]'));
      } catch {
        remember([]);
      }
    }
    return () => {
      live = false;
    };
  }, [key]);
  function show(k: string, p?: number) {
    open(k);
    tab(p ? 'read' : 'home');
    turn(p || 1);
    window.scrollTo(0, 0);
  }
  function quiz(kind: string, limit = 20) {
    if (!book) return;
    const list = book.questions.flatMap((q, i) => {
      const topic = units[id][unit];
      if (topic && (q.page < topic[1] || q.page > topic[2])) return [];
      return kind === 'all' ||
        kind === q.kind ||
        (kind === 'important' && q.important) ||
        (kind === 'mistakes' && miss.includes(i))
        ? [i]
        : [];
    });
    if (!list.length) {
      say('ماكو أسئلة بهذا الاختيار. جرّب كل الفصول.');
      return;
    }
    start(shuffle(list).slice(0, limit));
    mark({});
    jump(0);
    tab('quiz');
    say('');
    window.scrollTo(0, 0);
  }
  const index = queue[pos],
    q = book?.questions[index],
    chosen = answers[index];
  function choose(n: number) {
    if (!q || chosen !== undefined) return;
    mark({ ...answers, [index]: n });
    const latest = miss.filter((i) => i !== index);
    if (n !== q.answer) latest.push(index);
    remember(latest);
    try {
      localStorage.setItem(key, JSON.stringify(latest));
    } catch {
      say('تعذّر حفظ الأخطاء على الجهاز.');
    }
  }
  async function save() {
    try {
      say('جارٍ حفظ الملف…');
      const response = await fetch(pdf);
      if (
        !response.ok ||
        !response.headers.get('content-type')?.includes('pdf')
      )
        throw Error();
      await (await caches.open('nursing-pdfs-v3')).put(pdf, response);
      say('حُفظ الملف على الجهاز. تگدر تفتحه بدون نت.');
    } catch {
      say('ما تم حفظ الملف. جرّب رابط PDF المباشر.');
    }
  }
  return (
    <section className="campus workspace academy">
      {!id ? (
        <>
          <small>FINAL EXAM　 /　2027</small>
          <h1>مكتبة الفاينل</h1>
          <label className="line">
            <Search />
            <input
              type="search"
              placeholder="اسأل الملازم بالعربي أو الإنكليزي"
              value={query}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <p>
            بحث ذكي على جهازك. بعد اكتمال تحميل الموقع تگدر تدرس بدون نت. احفظ
            ملفات PDF بشكل منفصل.
          </p>
          {query && (
            <>
              <h2>أقرب الصفحات</h2>
              {!hits.length && (
                <p>
                  {model
                    ? 'جرّب مصطلحاً من المادة مثل uterus أو الدافعية'
                    : 'تحميل الفهرس…'}
                </p>
              )}
              {hits.map(({ ref: [k, n] }) => (
                <button
                  className="quiet"
                  key={k + n}
                  onClick={() => show(k, n)}
                >
                  {subjects.find((b) => b.id === k)?.name} · ص {n} ·{' '}
                  {units[k].find((u) => u[1] <= n && u[2] >= n)?.[0]}
                </button>
              ))}
            </>
          )}
          {books.map((b) => (
            <button
              className="panel subject"
              key={b.id}
              onClick={() => show(b.id)}
            >
              <span>
                <b>{b.name}</b>
                <small>
                  {b.en} · {b.pages} صفحة
                </small>
              </span>
              <time dir="ltr">
                {b.date.slice(5).split('-').reverse().join('/')}
              </time>
              <ArrowLeft size={18} />
            </button>
          ))}
          <details>
            <summary>جدول الامتحانات</summary>
            {subjects.map((b) => (
              <p key={b.id}>
                {b.name} · <bdi>{b.date}</bdi>
              </p>
            ))}
          </details>
        </>
      ) : (
        <>
          <button
            className="quiet"
            onClick={() => (mode === 'home' ? show('') : tab('home'))}
          >
            <ArrowRight size={16} />
            {mode === 'home' ? 'كل الملازم' : 'صفحة المادة'}
          </button>
          <h1>{subject?.name}</h1>
          {book && mode === 'home' && (
            <>
              <div className="flex gap-2 flex-wrap">
                <button className="primary" onClick={() => tab('read')}>
                  قراءة الملزمة
                </button>
                <a
                  className="quiet"
                  href={pdf}
                  target="_blank"
                  rel="noreferrer"
                >
                  فتح PDF
                </a>
                <button className="quiet" onClick={save}>
                  <Download size={17} /> حفظ بدون نت
                </button>
              </div>
              <button className="panel subject" onClick={() => tab('points')}>
                المهمات · {book.points.length} مقتطف <ArrowLeft />
              </button>
              <article className="panel">
                <h2>بنك الأسئلة · {book.questions.length}</h2>
                <p>
                  تدريب مبني على الملزمة، يشمل أسئلة مباشرة وإكمال نصوص مستخرجة
                  آلياً. راجع الصفحة الأصلية إذا لاحظت خطأ بالنص أو الإجابة.
                </p>
                <select
                  aria-label="الفصل"
                  value={unit}
                  onChange={(e) => focus(Number(e.target.value))}
                >
                  <option value="-1">كل الفصول</option>
                  {units[id].map(([title], i) => (
                    <option key={title} value={i}>
                      {title}
                    </option>
                  ))}
                </select>
                <button className="primary" onClick={() => quiz('important')}>
                  اختبرني بأهم ٢٠ سؤال
                </button>
                <button className="quiet" onClick={() => quiz('exam', 10)}>
                  ١٠ أسئلة مباشرة
                </button>
                <button className="quiet" onClick={() => quiz('gap', 10)}>
                  أكمل النص · ١٠ أسئلة
                </button>
                <button className="quiet" onClick={() => quiz('all', 500)}>
                  كل الأسئلة
                </button>
                <button className="quiet" onClick={() => quiz('mistakes', 500)}>
                  راجع أخطائي ({miss.length})
                </button>
              </article>
            </>
          )}
          {book && mode === 'read' && (
            <>
              <div className="line">
                <button disabled={page <= 1} onClick={() => turn(page - 1)}>
                  السابق
                </button>
                <select
                  aria-label="الصفحة"
                  value={page}
                  onChange={(e) => turn(Number(e.target.value))}
                >
                  {book.pages.map((_, i) => (
                    <option key={i} value={i + 1}>
                      صفحة {i + 1}
                    </option>
                  ))}
                </select>
                <button
                  disabled={page >= book.pages.length}
                  onClick={() => turn(page + 1)}
                >
                  التالي
                </button>
              </div>
              <a
                href={pdf + '#page=' + page}
                target="_blank"
                className="quiet"
                rel="noreferrer"
              >
                الصفحة الأصلية والرسوم ↗
              </a>
              <article
                className="panel"
                style={{ whiteSpace: 'pre-line', unicodeBidi: 'plaintext' }}
              >
                {book.pages[page - 1] || 'هذه الصفحة مصوّرة. افتح الأصل لعرضها.'}
              </article>
            </>
          )}
          {mode === 'points' &&
            book?.points.map((r, i) => (
              <button
                dir="auto"
                className="panel"
                key={i}
                onClick={() => {
                  turn(r.page);
                  tab('read');
                  window.scrollTo(0, 0);
                }}
              >
                {r.text}
                <small>ص {r.page}</small>
              </button>
            ))}
          {mode === 'quiz' && q && (
            <article className="panel">
              <small>
                السؤال {pos + 1} من {queue.length} · ص {q.page}
              </small>
              {q.kind === 'gap' && <p>اختر المصطلح الناقص حسب نص الملزمة</p>}
              <h2 dir="auto">{q.q}</h2>
              {q.ar && (
                <details>
                  <summary>الترجمة</summary>
                  {q.ar}
                </details>
              )}
              {q.options.map((o, i) => (
                <button
                  className="quiet choice"
                  key={i}
                  disabled={chosen !== undefined}
                  data-mark={
                    chosen === undefined
                      ? ''
                      : i === q.answer
                        ? 'yes'
                        : i === chosen
                          ? 'no'
                          : ''
                  }
                  dir="auto"
                  onClick={() => choose(i)}
                >
                  {o}
                </button>
              ))}
              {chosen !== undefined && (
                <>
                  <b role="status">
                    {chosen === q.answer
                      ? 'صح'
                      : 'الجواب الصحيح هو ' + q.options[q.answer]}
                  </b>
                  <p dir="auto">{q.explain}</p>
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={pdf + '#page=' + q.page}
                  >
                    راجع الأصل ↗
                  </a>
                </>
              )}
              <div className="line">
                <button disabled={!pos} onClick={() => jump(pos - 1)}>
                  السابق
                </button>
                <button
                  className="primary"
                  disabled={chosen === undefined}
                  onClick={() => {
                    if (pos + 1 === queue.length) tab('result');
                    else jump(pos + 1);
                    window.scrollTo(0, 0);
                  }}
                >
                  {pos + 1 === queue.length ? 'النتيجة' : 'التالي'}
                </button>
              </div>
            </article>
          )}
          {book && mode === 'result' && (
            <article className="panel">
              <h2>
                نتيجتك{' '}
                {
                  queue.filter((i) => answers[i] === book.questions[i].answer)
                    .length
                }{' '}
                من {queue.length}
              </h2>
              <button onClick={() => quiz('mistakes', 500)}>راجع أخطائي</button>
            </article>
          )}
        </>
      )}
      <p role="status">{note}</p>
    </section>
  );
}
