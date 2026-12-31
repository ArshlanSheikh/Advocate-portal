import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import { resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const About = () => {
  const { data, loading } = useFetch(
    (signal) => publicService.getAbout(signal),
    [],
  );
  const associationName =
    data?.associationName || FALLBACK_HOMEPAGE.settings.associationName;
  const president = data?.president || FALLBACK_HOMEPAGE.committee.president;
  const objectives =
    Array.isArray(data?.objectives) && data.objectives.length > 0
      ? data.objectives
      : [
          "Maintain cordial, dignified Bar-Bench coordination and courtroom standards.",
          "Promote continuing legal education on statutory reforms and digital e-Courts workflows.",
          "Deliver transparent welfare, insurance, and chamber support for all enrolled users.",
          "Expand pro-bono legal aid outreach for economically vulnerable litigants.",
        ];

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Institutional Charter &amp; Heritage</span>
          <h1>About {associationName}</h1>
          <p>
            {data?.introduction ||
              `Dedicated to upholding constitutional ethics, advancing legal scholarship, and protecting the dignity and welfare of legal practitioners since ${data?.establishedYear || 1986}.`}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {loading ? (
            <Loader label="Loading association details..." />
          ) : (
            <div
              className={styles.gridTwo}
              style={{ gap: 24, alignItems: "start" }}
            >
              <article className="card">
                <span className="kicker">History &amp; Founding Charter</span>
                <h2
                  style={{
                    fontFamily: "var(--font-serif)",
                    color: "var(--navy)",
                    marginTop: 6,
                  }}
                >
                  Built by the Bar, For Justice
                </h2>
                <p>
                  {data?.history ||
                    `Founded in ${data?.establishedYear || 1986} alongside the expansion of the District & Sessions Court Complex, ${associationName} serves legal practitioners before the District Judiciary, Tribunals, and Circuit Benches.`}
                </p>
                {data?.mission && <p>{data.mission}</p>}
                <h3
                  style={{
                    fontFamily: "var(--font-serif)",
                    color: "var(--navy)",
                    marginTop: 20,
                  }}
                >
                  Core Objectives
                </h3>
                <ul className={styles.benefitList}>
                  {objectives.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>

              <div style={{ display: "grid", gap: 18 }}>
                {president && (
                  <article className="card">
                    <span className="kicker">President&apos;s Message</span>
                    <div
                      style={{
                        display: "flex",
                        gap: 14,
                        alignItems: "center",
                        marginTop: 10,
                      }}
                    >
                      <img
                        src={resolveMediaUrl(
                          president.portraitUrl,
                          "/images/president-portrait.jpg",
                        )}
                        alt={president.fullName}
                        style={{
                          width: 76,
                          height: 76,
                          borderRadius: 10,
                          objectFit: "cover",
                        }}
                      />
                      <div>
                        <strong
                          style={{
                            fontFamily: "var(--font-serif)",
                            color: "var(--navy)",
                            fontSize: 18,
                          }}
                        >
                          {president.fullName}
                        </strong>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--muted)",
                            fontWeight: 700,
                          }}
                        >
                          {president.designation}{" "}
                          {president.tenureLabel
                            ? `(${president.tenureLabel})`
                            : ""}
                        </div>
                      </div>
                    </div>
                    <blockquote
                      style={{
                        margin: "14px 0 0",
                        paddingLeft: 14,
                        borderLeft: "3px solid var(--gold)",
                        color: "var(--ink)",
                        fontSize: 12,
                        lineHeight: 1.6,
                      }}
                    >
                      &ldquo;
                      {data?.presidentMessage ||
                        "Our digital portal brings complete transparency to Bar circulars, user rolls, fee receipts, and welfare disbursements—strengthening trust across every designation in our Bar."}
                      &rdquo;
                    </blockquote>
                  </article>
                )}

                <article
                  className="card"
                  style={{ background: "var(--cream)" }}
                >
                  <span className="kicker">Mission &amp; Vision</span>
                  <h3
                    style={{
                      fontFamily: "var(--font-serif)",
                      color: "var(--navy)",
                      margin: "6px 0 8px",
                    }}
                  >
                    Vision Statement
                  </h3>
                  <p style={{ margin: "0 0 12px" }}>
                    {data?.vision ||
                      "To cultivate an independent, technologically fluent, and ethically anchored Bar capable of serving justice efficiently in a digital judicial ecosystem."}
                  </p>
                  <Link to={PATHS.COMMITTEE} className={`btn btn-primary btn-sm ${styles.committeeBtn}`}>
                    Meet Governing Committee &rarr;
                  </Link>
                </article>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default About;
