import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HERO_CONFIG } from "../../../data/heroConfig.js";
import styles from "./HeroSlider.module.css";

const HeroSlider = ({ config = HERO_CONFIG }) => {
  const images = config.images || [];
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (images.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % images.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [images.length]);

  if (!images.length) return null;

  return (
    <section
      className={styles.hero}
      aria-roledescription="carousel"
      aria-label="Association Highlights"
    >
      <div className={styles.mediaStage}>
        {images.map((img, idx) => (
          <div key={img.src} className={`${styles.slide} ${idx === current ? styles.slideActive : ""}`}>
            <img src={img.src} alt={img.alt} />
          </div>
        ))}
        <div className={styles.overlay} aria-hidden="true" />
      </div>

      <div className={`wrap ${styles.contentWrap}`}>
        <div className={styles.copy}>
          <h1>{config.heading}</h1>
          <div className={styles.ctas}>
            {/* <Link className={styles.ctaPrimary} to={config.ctaPrimary.to}>
              {config.ctaPrimary.label}
            </Link>
            <Link className={styles.ctaSecondary} to={config.ctaSecondary.to}>
              {config.ctaSecondary.label}
            </Link> */}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSlider;
