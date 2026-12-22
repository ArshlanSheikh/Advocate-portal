import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useAuth } from "../../../hooks/useAuth.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import { formatCurrency } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const FALLBACK_TIERS = [
  {
    _id: "t1",
    name: "Ordinary Annual Member",
    description: "For enrolled advocates practicing regularly before the District Courts.",
    admissionFee: 1500,
    renewalFee: 1200,
    durationMonths: 12,
    benefits: ["Bar Library & e-Courts terminal access", "Annual Bar Identity Card", "Voting rights after 1 year"],
  },
  {
    _id: "t2",
    name: "Life Member",
    description: "One-time enrollment providing permanent standing and full welfare trust coverage.",
    admissionFee: 12000,
    renewalFee: 0,
    durationMonths: null,
    benefits: ["Lifetime Bar membership & smart ID", "Priority chamber allotment eligibility", "Advocates Benevolent Fund coverage"],
  },
  {
    _id: "t3",
    name: "Associate / Junior Member",
    description: "Subsidized entry tier for newly enrolled advocates under 3 years of practice.",
    admissionFee: 750,
    renewalFee: 500,
    durationMonths: 12,
    benefits: ["Full Central Library & Wi-Fi access", "Mentorship & CLE seminar fee waiver", "Junior Welfare assistance"],
  },
];

const MembershipInfo = () => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data, loading } = useFetch((signal) => publicService.getMembershipCategories(signal), []);
  const tiers =
    data?.categories?.length > 0
      ? data.categories
      : Array.isArray(data) && data.length > 0
      ? data
      : FALLBACK_TIERS;

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Enrollment, Categories &amp; Fee Structure</span>
          <h1>Bar Association Membership</h1>
          <p>
            Open to all advocates holding an active State Bar Council Certificate of Enrollment under the
            Advocates Act, 1961.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {loading ? (
            <Loader label="Loading membership categories..." />
          ) : (
            <div className={styles.gridThree}>
              {tiers.map((tier) => (
                <article key={tier._id} className={styles.tierCard}>
                  <div>
                    <span className="status-pill status-pill--neutral">
                      {tier.durationMonths ? `${tier.durationMonths} Months` : "Lifetime"}
                    </span>
                    <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "10px 0 4px" }}>
                      {tier.name}
                    </h2>
                    <div className={styles.price}>{formatCurrency(tier.admissionFee)}</div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      {tier.renewalFee > 0
                        ? `Annual Renewal: ${formatCurrency(tier.renewalFee)}`
                        : "One-time Lifetime Admission Fee"}
                    </div>
                    <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 10 }}>{tier.description}</p>
                    {Array.isArray(tier.benefits) && tier.benefits.length > 0 && (
                      <ul className={styles.benefitList}>
                        {tier.benefits.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {isAuthenticated ? (
                    <Link to={PATHS.USER_MEMBERSHIP} className="btn btn-primary">
                      Apply Online &rarr;
                    </Link>
                  ) : (
                    <a
                      href={PATHS.SIGNUP}
                      className="btn btn-primary"
                      onClick={(e) => {
                        e.preventDefault();
                        openAuthModal("signup");
                      }}
                    >
                      Apply Online &rarr;
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}

          <div className="card" style={{ marginTop: 28, background: "var(--cream)" }}>
            <h3 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", marginTop: 0 }}>
              4-Step Digital Onboarding Process
            </h3>
            <p style={{ margin: "0 0 12px" }}>
              1. Create a Member Account &bull; 2. Complete Bar Enrollment Profile &amp; Upload Bar Council Sanad &bull;
              3. Submit Category Application &bull; 4. Settle Fees Online &amp; Download Official Receipt.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {isAuthenticated ? (
                <Link to={PATHS.USER_MEMBERSHIP} className="btn btn-primary btn-sm">
                  Go to Membership Portal
                </Link>
              ) : (
                <>
                  <a
                    href={PATHS.SIGNUP}
                    className="btn btn-primary btn-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      openAuthModal("signup");
                    }}
                  >
                    Register New Member
                  </a>
                  <a
                    href={PATHS.LOGIN}
                    className="btn btn-outline btn-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      openAuthModal("login");
                    }}
                  >
                    Existing Member Sign In
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default MembershipInfo;
