import { useState } from "react";
import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import HeroSlider from "../../../components/public/HeroSlider/HeroSlider.jsx";
import AnnouncementMarquee from "../../../components/public/AnnouncementMarquee/AnnouncementMarquee.jsx";
import VerticalNotices from "../../../components/public/VerticalNotices/VerticalNotices.jsx";
import ResourceGrid from "../../../components/public/ResourceGrid/ResourceGrid.jsx";
import CommitteeShowcase from "../../../components/public/CommitteeShowcase/CommitteeShowcase.jsx";
import MemberPreview from "../../../components/public/MemberPreview/MemberPreview.jsx";
import GalleryCollage from "../../../components/public/GalleryCollage/GalleryCollage.jsx";
import styles from "./Home.module.css";

const Home = () => {
  const { data } = useFetch((signal) => publicService.getHomepage(signal), [], {
    initialData: null,
  });

  const payload = data || FALLBACK_HOMEPAGE;
  const settings = payload.settings || FALLBACK_HOMEPAGE.settings;
  const heroSlides =
    payload.heroSlides?.length > 0 ? payload.heroSlides : FALLBACK_HOMEPAGE.heroSlides;
  const latestNotices =
    payload.latestNotices?.length > 0 ? payload.latestNotices : FALLBACK_HOMEPAGE.latestNotices;
  const marqueeItems =
    payload.marqueeNotices?.length > 0 ? payload.marqueeNotices : latestNotices.slice(0, 4);
  const resources =
    payload.resources?.length > 0 ? payload.resources : FALLBACK_HOMEPAGE.resources;
  const committee = payload.committee?.president
    ? payload.committee
    : FALLBACK_HOMEPAGE.committee;
  const featuredMembers =
    payload.featuredMembers?.length > 0
      ? payload.featuredMembers
      : FALLBACK_HOMEPAGE.featuredMembers;
  const gallery =
    payload.gallery?.length > 0 ? payload.gallery : FALLBACK_HOMEPAGE.gallery;
  const upcomingEvents =
    payload.upcomingEvents?.length > 0
      ? payload.upcomingEvents
      : FALLBACK_HOMEPAGE.upcomingEvents;
  const stats = payload.stats || FALLBACK_HOMEPAGE.stats;

  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    mobile: "",
    subject: "",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: "", text: "" });
    try {
      await publicService.submitEnquiry(contactForm);
      setFeedback({
        type: "success",
        text: "Your enquiry has been submitted to the Bar Association Secretariat.",
      });
      setContactForm({ name: "", email: "", mobile: "", subject: "", message: "" });
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Unable to send enquiry." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <HeroSlider slides={heroSlides} />

      {settings.marqueeEnabled !== false && <AnnouncementMarquee items={marqueeItems} />}

      <section className={`section ${styles.noticeHighlight}`} id="notices">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Official Registry &amp; Circulars</span>
              <h2>Latest Notices &amp; Announcements</h2>
              <p>
                Official circulars, General Body schedules, election rolls, and court holiday rosters
                published by the Association Secretariat.
              </p>
            </div>
            <Link to={PATHS.NOTICES} className="btn btn-outline btn-sm">
              View All Notices &rarr;
            </Link>
          </div>
          <VerticalNotices notices={latestNotices} />

          <div className={styles.statsRibbon}>
            <div>
              <strong>{Number(stats.registeredAdvocates || 1850).toLocaleString("en-IN")}+</strong>
              <span>Verified Advocate Members</span>
            </div>
            <div>
              <strong>{stats.yearsOfService || 40}+ Years</strong>
              <span>Institutional Bar Heritage</span>
            </div>
            <div>
              <strong>{stats.committeeCount || 15} Bearers</strong>
              <span>Elected Governing Council</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="resources">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Judicial Portals &amp; Legal Tools</span>
              <h2>Official Member Resources</h2>
              <p>Direct gateways to courts, cause lists, e-Filing, Bar Council rules, and statutory libraries.</p>
            </div>
            <Link to={PATHS.RESOURCES} className="btn btn-outline btn-sm">
              Explore Directory &rarr;
            </Link>
          </div>
          <ResourceGrid resources={resources} />
        </div>
      </section>

      <section className="section alt" id="about">
        <div className="wrap">
          <div className={styles.aboutGrid}>
            <div className={styles.aboutMedia}>
              <img src="/images/modern-atrium.jpg" alt="District Bar Association Complex" loading="lazy" />
            </div>
            <div className={styles.aboutContent}>
              <span className="kicker">Our Heritage &amp; Mandate</span>
              <h3>Four Decades of Professional Solidarity &amp; Justice</h3>
              <p>
                Established within the District Court Precinct, {settings.associationName} unites advocates
                across civil, criminal, constitutional, and commercial practice to protect Bar independence
                and uphold courtroom decorum.
              </p>
              <div className={styles.pillars}>
                <div className={styles.pillar}>
                  <strong>Member Welfare &amp; Chambers</strong>
                  <span>Group medical coverage, junior stipend assistance, and transparent chamber allotments.</span>
                </div>
                <div className={styles.pillar}>
                  <strong>Central Law Library &amp; e-Courts</strong>
                  <span>Curated reporter archives, digital research terminals, and daily e-Filing assistance.</span>
                </div>
              </div>
              <div style={{ marginTop: 16 }}>
                <Link to={PATHS.ABOUT} className="btn btn-primary btn-sm">
                  Read Charter &amp; Mission &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="committee">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Elected Office Bearers</span>
              <h2>Governing Committee</h2>
              <p>Elected office bearers leading institutional administration, Bar-Bench liaison, and welfare.</p>
            </div>
            <Link to={PATHS.COMMITTEE} className="btn btn-outline btn-sm">
              Full Committee &amp; Past Tenure &rarr;
            </Link>
          </div>
          <CommitteeShowcase committee={committee} />
        </div>
      </section>

      <section className="section alt" id="members">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Public Bar Roll</span>
              <h2>Advocate Member Directory</h2>
              <p>Search verified practicing advocates by name, State Bar enrollment ID, or practice area.</p>
            </div>
            <Link to={PATHS.DIRECTORY} className="btn btn-outline btn-sm">
              View All Members &rarr;
            </Link>
          </div>
          <MemberPreview members={featuredMembers} />

          <div className={styles.membershipBanner}>
            <div>
              <span className="kicker">Enrollment &amp; Renewal</span>
              <h3>Apply for Bar Association Membership</h3>
              <p>
                New advocates and existing practitioners can submit credentials, verify Bar Council enrollment,
                and settle annual or life membership dues digitally.
              </p>
            </div>
            <div className={styles.bannerActions}>
              <Link to={PATHS.MEMBERSHIP_INFO} className="btn btn-gold">
                View Fee Schedule
              </Link>
              <Link to={PATHS.SIGNUP} className="btn btn-outline-light">
                Member Registration
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="gallery">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Institutional Archives</span>
              <h2>Gallery &amp; Moments</h2>
              <p>Annual felicitations, continuing legal education workshops, and community legal aid camps.</p>
            </div>
            <Link to={PATHS.GALLERY} className="btn btn-outline btn-sm">
              View Full Gallery &rarr;
            </Link>
          </div>
          <GalleryCollage items={gallery} />
        </div>
      </section>

      <section className="section alt" id="events">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Bar Calendar</span>
              <h2>Upcoming Events &amp; Seminars</h2>
              <p>Scheduled General Body meetings, continuing legal education sessions, and welfare clinics.</p>
            </div>
            <Link to={PATHS.EVENTS} className="btn btn-outline btn-sm">
              All Events &rarr;
            </Link>
          </div>
          <div className={styles.eventsGrid}>
            {upcomingEvents.map((ev) => {
              const dt = new Date(ev.eventDate);
              const day = Number.isNaN(dt.getTime()) ? "--" : dt.getDate();
              const mon = Number.isNaN(dt.getTime())
                ? "TBA"
                : dt.toLocaleDateString("en-IN", { month: "short" });
              return (
                <article key={ev._id || ev.title} className={styles.eventCard}>
                  <div className={styles.dateBox}>
                    <strong>{day}</strong>
                    <span>{mon}</span>
                  </div>
                  <div>
                    <h3>{ev.title}</h3>
                    <div className={styles.eventVenue}>{ev.venue}</div>
                    <p>{ev.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section" id="contact">
        <div className="wrap">
          <div className={styles.secHead}>
            <div>
              <span className="kicker">Association Secretariat</span>
              <h2>Contact &amp; Chamber Office</h2>
              <p>Reach out to the Bar Secretariat for chamber enquiries, ID card verification, or library access.</p>
            </div>
          </div>

          <div className={styles.contactGrid}>
            <div className={styles.contactInfoCard}>
              <h3>Bar Secretariat Desk</h3>
              <div className={styles.infoList}>
                <div>
                  <strong>Address</strong>
                  {settings.address}
                </div>
                <div>
                  <strong>Telephone</strong>
                  {settings.phone}
                </div>
                <div>
                  <strong>Email</strong>
                  {settings.email}
                </div>
                <div>
                  <strong>Office Hours</strong>
                  {settings.officeHours}
                </div>
              </div>
            </div>

            <form className="card" onSubmit={handleContactSubmit}>
              <h3 style={{ margin: "0 0 14px", fontFamily: "var(--font-serif)", color: "var(--navy)" }}>
                Send an Official Enquiry
              </h3>
              <div className={styles.formGrid}>
                {feedback.text && (
                  <div className={feedback.type === "success" ? styles.alertSuccess : styles.alertError}>
                    {feedback.text}
                  </div>
                )}
                <input
                  className="field"
                  required
                  placeholder="Your Full Name"
                  value={contactForm.name}
                  onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <input
                    className="field"
                    type="email"
                    required
                    placeholder="Email Address"
                    value={contactForm.email}
                    onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                  />
                  <input
                    className="field"
                    placeholder="Phone Number"
                    value={contactForm.mobile}
                    onChange={(e) => setContactForm((p) => ({ ...p, mobile: e.target.value }))}
                  />
                </div>
                <input
                  className="field"
                  required
                  placeholder="Subject"
                  value={contactForm.subject}
                  onChange={(e) => setContactForm((p) => ({ ...p, subject: e.target.value }))}
                />
                <textarea
                  className="field"
                  rows={4}
                  required
                  placeholder="Write your enquiry for the Secretariat..."
                  value={contactForm.message}
                  onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                />
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Submitting..." : "Submit Enquiry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
