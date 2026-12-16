import { useState } from "react";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import GalleryCollage from "../../../components/public/GalleryCollage/GalleryCollage.jsx";
import styles from "../PublicPages.module.css";

const GALLERY_CATEGORIES = ["", "Ceremony", "Seminar", "Library", "Outreach", "Infrastructure"];

const Gallery = () => {
  const [category, setCategory] = useState("");
  const { data, loading } = useFetch(
    (signal) => publicService.getGallery({ category, limit: 30 }, signal),
    [category]
  );

  const items =
    data?.items?.length > 0
      ? data.items
      : Array.isArray(data) && data.length > 0
      ? data
      : category === ""
      ? FALLBACK_HOMEPAGE.gallery
      : [];

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Bar Visual Archive</span>
          <h1>Photo Gallery</h1>
          <p>Photographs from Bar ceremonies, CLE lectures, legal aid outreach, and library milestones.</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup}>
              {GALLERY_CATEGORIES.map((cat) => (
                <button
                  key={cat || "all"}
                  type="button"
                  className={`btn btn-sm ${category === cat ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat || "All Albums"}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <Loader label="Loading gallery..." />
          ) : items.length === 0 ? (
            <EmptyState title="No photographs in this category" message="Try selecting another album filter." />
          ) : (
            <GalleryCollage items={items} />
          )}
        </div>
      </section>
    </div>
  );
};

export default Gallery;
