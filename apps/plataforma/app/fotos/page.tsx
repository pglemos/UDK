import type { Metadata } from "next";
import { PhotoGallery } from "../../components/race/photo-gallery";
import { RaceShell } from "../../components/race/race-shell";
import { PageHero } from "../../components/race/ui";
import { finalGallery, galleries, galleryVideos } from "../../lib/gallery";

export const metadata: Metadata = {
  title: "Fotos e vídeos",
  description: "Fotos e vídeos do campeonato Ultras do Kart 2026.",
  alternates: { canonical: "/fotos" },
  openGraph: { images: [finalGallery.photos[0]!.src] },
};

export default function PhotosPage() {
  return (
    <RaceShell>
      <main id="conteudo" tabIndex={-1} className="udk-page tg-internal-page">
        <PageHero title="Fotos e vídeos" description="Temporada 2026 no Kartódromo de Betim." />
        <div className="udk-gallery-section">
          <div className="race-container">
            <nav className="udk-album-nav" aria-label="Álbuns">
              {galleries.map((album) => (
                <a href={`#${album.slug}`} key={album.slug}>
                  {album.title} ({album.photos.length})
                </a>
              ))}
              <a href="#videos">Vídeos ({galleryVideos.length})</a>
            </nav>

            {galleries.map((album) => (
              <section id={album.slug} key={album.slug} className="udk-album">
                <h2>{album.title}</h2>
                <p>
                  <time dateTime={album.date}>{album.dateLabel}</time>
                </p>
                <PhotoGallery photos={album.photos} />
              </section>
            ))}

            <section id="videos" className="udk-album">
              <h2>Vídeos</h2>
              <ul className="udk-videos">
                {galleryVideos.map((item) => (
                  <li key={item.src}>
                    <video
                      controls
                      playsInline
                      preload="none"
                      poster={item.poster}
                      src={item.src}
                      aria-label={item.title}
                    />
                    <h3>{item.title}</h3>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </main>
    </RaceShell>
  );
}
