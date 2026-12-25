import { resolveMediaUrl, splitCommittee } from "../../../utils/formatters.js";
import styles from "./CommitteeShowcase.module.css";
import { useEffect, useRef, useState } from "react";

const CommitteeShowcase = ({ committee, showExecutive = true }) => {
  const { president, officeBearers, executiveMembers } =
    splitCommittee(committee);


  const execScrollRef = useRef(null);
  const execViewportRef = useRef(null);
  const [isExecPaused, setIsExecPaused] = useState(false);
  const [execOffset, setExecOffset] = useState(0);

  useEffect(() => {
    if (!showExecutive || executiveMembers.length <= 5 || isExecPaused) {
      return;
    }

    const interval = setInterval(() => {
      setExecOffset((previous) => previous + 1);
    }, 30);

    return () => clearInterval(interval);
  }, [showExecutive, executiveMembers.length, isExecPaused]);

  useEffect(() => {
    const track = execScrollRef.current;

    if (!track || executiveMembers.length <= 5) return;

    const firstGroup = track.children[0];

    if (!firstGroup) return;

    const groupWidth = firstGroup.getBoundingClientRect().width;

    if (execOffset >= groupWidth) {
      setExecOffset(0);
      return;
    }

    track.style.transform = `translateX(-${execOffset}px)`;
  }, [execOffset, executiveMembers.length]);

  useEffect(() => {
    const viewport = execViewportRef.current;

    if (!viewport) return;

    const updateCardWidth = () => {
      const availableWidth = viewport.clientWidth - 96;
      const totalGap = 12 * 4;
      const cardWidth = (availableWidth - totalGap) / 5;

      viewport.style.setProperty("--card-w", `${cardWidth}px`);
    };

    updateCardWidth();

    const observer = new ResizeObserver(updateCardWidth);
    observer.observe(viewport);

    return () => observer.disconnect();
  }, [showExecutive, executiveMembers.length]);
  // useEffect(() => {
  //   const container = execScrollRef.current;

  //   if (!container || executiveMembers.length <= 5) return;

  //   const handleScrollEnd = () => {
  //     const card = container.querySelector("[data-exec-card]");

  //     if (!card) return;

  //     const distance = card.getBoundingClientRect().width + 12;
  //     const loopWidth = distance * executiveMembers.length;

  //     if (container.scrollLeft >= loopWidth - 1) {
  //       container.scrollLeft -= loopWidth;
  //     }
  //   };

  //   container.addEventListener("scrollend", handleScrollEnd);

  //   return () => {
  //     container.removeEventListener("scrollend", handleScrollEnd);
  //   };
  // }, [executiveMembers.length]);

  // useEffect(() => {
  //   if (!showExecutive || executiveMembers.length <= 5 || isExecPaused) {
  //     return;
  //   }

  //   const interval = setInterval(() => {
  //     const container = execScrollRef.current;

  //     if (!container) return;

  //     const card = container.querySelector("[data-exec-card]");

  //     if (!card) return;

  //     const distance = card.getBoundingClientRect().width + 12;

  //     container.scrollBy({
  //       left: distance,
  //       behavior: "smooth",
  //     });
  //   }, 2500);

  //   return () => clearInterval(interval);
  // }, [showExecutive, executiveMembers.length, isExecPaused]);

  return (
    <div>
      
      <div className={styles.committeeRow}>
        {president && (
          <article className={styles.presidentFeature}>
            <img
              src={resolveMediaUrl(
                president.portraitUrl,
                "/images/president-portrait.jpg",
              )}
              alt={`${president.fullName}, ${president.designation}`}
              loading="lazy"
            />
            <div>
              <small>
                {president.designation || "President"}
                {president.tenureLabel
                  ? ` \u2022 Term ${president.tenureLabel}`
                  : ""}
              </small>
              <h3>{president.fullName}</h3>
              <p>{president.shortBio}</p>
            </div>
          </article>
        )}

        <div className={styles.peopleGrid}>
          {officeBearers.map((member) => (
            <article
              key={member._id || member.fullName}
              className={styles.person}
            >
              <div className={styles.personPhoto}>
                <img
                  src={resolveMediaUrl(
                    member.portraitUrl,
                    "/images/vice-president-portrait.jpg",
                  )}
                  alt={`${member.fullName}, ${member.designation}`}
                  loading="lazy"
                />
              </div>
              <div className={styles.personInfo}>
                <small>{member.designation}</small>
                <h3>{member.fullName}</h3>
                {/* {member.shortBio && <p>{member.shortBio}</p>} */}
              </div>
            </article>
          ))}
        </div>
      </div>
      {showExecutive && executiveMembers.length > 0 && (
        <>
          <h3 className={styles.execHeading}>Executive Committee Members</h3>

          <div className={styles.execCarousel}>
            <button
              type="button"
              className={styles.execArrow}
              aria-label="Previous members"
              // onMouseEnter={() => setIsExecPaused(true)}
              // onMouseLeave={() => setIsExecPaused(false)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") {
                  setIsExecPaused(true);
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") {
                  setIsExecPaused(false);
                }
              }}
              onClick={() => {
                // setIsExecPaused(true);
                setExecOffset((previous) => Math.max(0, previous - 150));
              }}
            >
              &#10094;
            </button>

            <div className={styles.execViewport} ref={execViewportRef}>
              <div
                className={styles.execTrack}
                ref={execScrollRef}
                // onMouseEnter={() => setIsExecPaused(true)}
                // onMouseLeave={() => setIsExecPaused(false)}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") {
                    setIsExecPaused(true);
                  }
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") {
                    setIsExecPaused(false);
                  }
                }}
              >
                {[0, 1].map((group) => (
                  <div className={styles.execGroup} key={group}>
                    {executiveMembers.map((exec, index) => (
                      <article
                        key={`${group}-${exec._id || exec.fullName}-${index}`}
                        className={styles.person}
                      >
                        <div className={styles.personPhoto}>
                          <img
                            src={resolveMediaUrl(
                              exec.portraitUrl,
                              "/images/exec-1.svg",
                            )}
                            alt={exec.fullName}
                            loading="lazy"
                          />
                        </div>

                        <div className={styles.personInfo}>
                          <small>
                            {exec.designation || "Executive Member"}
                          </small>
                          <h3>{exec.fullName}</h3>
                          {exec.shortBio && <p>{exec.shortBio}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              className={styles.execArrow}
              aria-label="Next members"
              // onMouseEnter={() => setIsExecPaused(true)}
              // onMouseLeave={() => setIsExecPaused(false)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") {
                  setIsExecPaused(true);
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") {
                  setIsExecPaused(false);
                }
              }}
              onClick={() => {
                // setIsExecPaused(true);

                const track = execScrollRef.current;
                const group = track?.children[0];

                if (!group) return;

                const width = group.getBoundingClientRect().width;

                setExecOffset((previous) =>
                  previous + 150 >= width ? 0 : previous + 150,
                );
              }}
            >
              &#10095;
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default CommitteeShowcase;
