import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styles from "./HeroSlider.module.css";

const HeroSlider = ({ slides = [] }) => {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  if (!slides.length) return null;
  const active = slides[current] || slides[0];

  return (
    <section
      className={styles.hero}
      aria-roledescription="carousel"
      aria-label="Association Highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={styles.slides}>
        {slides.map((slide, idx) => (
          <div key={idx} className={`${styles.slide} ${idx === current ? styles.slideActive : ""}`}>
            <img src={slide.imageUrl} alt={slide.title} />
          </div>
        ))}
      </div>
      <div className={styles.scrim} aria-hidden="true" />

      <div className={`wrap ${styles.contentWrap}`}>
        <div className={styles.copy}>
          <div className={styles.eyebrow}>{active.eyebrow}</div>
          <h1>{active.title}</h1>
          <p>{active.description}</p>
          <div className={styles.ctas}>
            {active.cta1Label && (
              <Link className="btn btn-gold" to={active.cta1Link || "/about"}>
                {active.cta1Label}
              </Link>
            )}
            {active.cta2Label && (
              <Link className="btn btn-outline-light" to={active.cta2Link || "/membership"}>
                {active.cta2Label}
              </Link>
            )}
          </div>
        </div>
      </div>

      {slides.length > 1 && (
        <div className={styles.navBar}>
          <div className={`wrap ${styles.navInner}`}>
            <div className={styles.dots} role="tablist" aria-label="Choose slide">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`${styles.dot} ${idx === current ? styles.dotActive : ""}`}
                  onClick={() => setCurrent(idx)}
                  aria-label={`Slide ${idx + 1}`}
                />
              ))}
            </div>
            <div className={styles.arrows}>
              <button
                type="button"
                className={styles.arrowBtn}
                onClick={() => setCurrent((current - 1 + slides.length) % slides.length)}
                aria-label="Previous slide"
              >
                &lsaquo;
              </button>
              <button
                type="button"
                className={styles.arrowBtn}
                onClick={() => setCurrent((current + 1) % slides.length)}
                aria-label="Next slide"
              >
                &rsaquo;
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default HeroSlider;
