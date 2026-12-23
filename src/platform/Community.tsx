import {
  ArrowUpLeft,
  Instagram,
  Music2,
  GraduationCap,
  Users,
  Pill,
  Syringe,
  BookOpen,
  Images,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { highlights, instagramProfile } from './core';
const icons = [GraduationCap, Users, Pill, Syringe, BookOpen];
export function Community() {
  const { eventConfig, navigateTo, currentPage } = useApp();
  const handle = instagramProfile(eventConfig.instagramUrl);
  return (
    <section className="campus community" id="accounts">
      <div className="sectionHeading">
        <h2>حسابات المنصة</h2>
        <span>جمهورية التمريض</span>
      </div>
      <div className="networks">
        <a
          href={'https://www.instagram.com/' + handle + '/'}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Instagram /> إنستغرام <bdi dir="ltr">@{handle}</bdi>
          <ArrowUpLeft />
        </a>
        <a
          href="https://www.tiktok.com/@nurs10e"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Music2 /> تيك توك <bdi dir="ltr">@nurs10e</bdi>
          <ArrowUpLeft />
        </a>
      </div>
      {handle.toLowerCase() === 'uofaon.1' && (
        <>
          <div className="sectionHeading">
            <h2>من هايلايت الدفعة</h2>
            <span>يفتح في إنستغرام</span>
          </div>
          <div className="albums">
            {highlights.map(([name, id], i) => {
              const Icon = icons[i];
              return (
                <a
                  key={id}
                  href={
                    'https://www.instagram.com/stories/highlights/' + id + '/'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>
                    <Icon size={28} />
                  </span>
                  {name}
                </a>
              );
            })}
          </div>
        </>
      )}
      {currentPage !== 'gallery' && (
        <button className="quiet" onClick={() => navigateTo('gallery')}>
          <Images size={18} /> معرض صور الدفعة
        </button>
      )}
    </section>
  );
}
