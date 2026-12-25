import { useRef, useState } from 'react';
import { Instagram, Play, X, ArrowUpLeft } from 'lucide-react';
import { highlights } from './core';
const videos = [
  'DhS_4Ovod0b',
  'DhQyal7IM87',
  'DhAn-Azoqf9',
  'Dg9uGXtoO7V',
  'Dg5fAYKoena',
  'Dg48j9XIgza',
  'Dg4zydHIpPR',
  'Df2ms-vxc45',
  'DfXFMHYoh-B',
  'DXxJ50oowlT',
  'DXw4emeohrk',
  'DXe3bpUoops',
];
const dates = [
  '23 كانون الأول',
  '22 كانون الأول',
  '16 كانون الأول',
  '15 كانون الأول',
  '13 كانون الأول',
  '13 كانون الأول',
  '13 كانون الأول',
  '17 تشرين الثاني',
  '5 تشرين الثاني',
  '30 نيسان',
  '30 نيسان',
  '23 نيسان',
];
export function Community() {
  const [all, toggle] = useState(false),
    [id, select] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <section className="campus social">
      <div className="networks">
        <a
          href="https://www.instagram.com/uofaon.1/"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img width="46" height="46" src="/feed/avatar.jpg" alt="" />
          <span>
            جمهورية التمريض<small dir="ltr">@uofaon.1</small>
          </span>
          <Instagram />
        </a>
        <a
          href="https://www.tiktok.com/@nurs10e"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>
            تيك توك<small dir="ltr">@nurs10e</small>
          </span>
          <ArrowUpLeft />
        </a>
      </div>
      <div className="albums">
        {highlights.map(([title, id]) => (
          <a
            key={id}
            target="_blank"
            rel="noopener noreferrer"
            href={'https://www.instagram.com/stories/highlights/' + id + '/'}
          >
            <img src={'/feed/' + id + '.jpg'} alt="" />
            {title}
          </a>
        ))}
      </div>
      <div className="sectionHeading">
        <h2>منشورات الدفعة</h2>
        <button onClick={() => toggle(!all)}>
          {all ? 'عرض أقل' : 'عرض الكل (12)'}
        </button>
      </div>
      <div className="reels">
        {videos.slice(0, all ? 12 : 3).map((v, i) => (
          <button
            key={v}
            onClick={() => {
              select(v);
              dialog.current?.showModal();
            }}
            aria-label={'شاهد ريل ' + dates[i]}
          >
            <img
              loading={i > 2 ? 'lazy' : 'eager'}
              src={'/feed/' + v + '.jpg'}
              alt=""
            />
            <Play size={18} fill="white" />
            <span>{dates[i]}</span>
          </button>
        ))}
      </div>
      <dialog className="movie" ref={dialog} onClose={() => select('')}>
        {id && (
          <>
            <div className="sectionHeading">
              <a
                href={'https://www.instagram.com/uofaon.1/reel/' + id + '/'}
                target="_blank"
                rel="noopener noreferrer"
              >
                فتح المقطع في إنستغرام ↗
              </a>
              <button
                aria-label="إغلاق"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            <iframe
              title="ريل الدفعة"
              src={'https://www.instagram.com/reel/' + id + '/embed/'}
              allowFullScreen
              referrerPolicy="no-referrer"
            />
          </>
        )}
      </dialog>
    </section>
  );
}
