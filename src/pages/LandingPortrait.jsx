import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import PlanetPortrait from "../components/Planet/PlanetPortrait";
import MoonPortrait from "../components/Moon/MoonPortrait";
import SunPortrait from "../components/Sun/SunPortrait";
import Header from "../components/Header/Header";
import { planets, directCoursePlanets, viewMoonIcons } from "../data/planets";
import { db } from "../firebase";
import { collection, getDocs } from "firebase/firestore";

export default function LandingPortrait({ currentLang, setCurrentLang }) {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(null);
  const [previousIndex, setPreviousIndex] = useState(null);
  const [planetSize] = useState(80);
  const [sunSize] = useState(150);
  const [hasShiftedLeft, setHasShiftedLeft] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [scrollDirection, setScrollDirection] = useState("down");
  const [isLoaded, setIsLoaded] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isSwitchingView, setIsSwitchingView] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [courseVisibility, setCourseVisibility] = useState({});
  const [isVisibilityLoaded, setIsVisibilityLoaded] = useState(false);
  const [isCourseView, setIsCourseView] = useState(false);
  const switchTimersRef = useRef([]);

  useEffect(() => {
    const urls = [
      viewMoonIcons?.senses?.[currentLang],
      viewMoonIcons?.courseView?.[currentLang],
    ].filter(Boolean);
    urls.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, [currentLang]);

  useEffect(() => {
    return () => {
      switchTimersRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  const [viewport, setViewport] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  // Dynamic SEO Metadata for Homepage
  useEffect(() => {
    const isEn = currentLang === "en";

    document.title = isEn
      ? "Atelier Sinnesküche | Creative Community Space & Courses in Schlieren"
      : "Atelier Sinnesküche | Gemeinschaftsort & Kurse in Schlieren";

    let metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        isEn
          ? "Atelier Sinnesküche is a creative community space in Schlieren offering multisensory courses in pottery, singing, web design, and arts."
          : "Die Sinnesküche ist ein kreativer Gemeinschaftsort in Schlieren mit multisensuellen Kursen in Töpfern, Gesang, Webdesign und Kunst.",
      );
    }

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", "https://sinneskueche.ch/");
  }, [currentLang]);

  // Schema.org Structured Data
  useEffect(() => {
    const schemaData = {
      "@context": "https://schema.org",
      "@type": "EducationalOrganization",
      name: "Atelier Sinnesküche",
      url: "https://sinneskueche.ch/",
      logo: "https://sinneskueche.ch/favicon.png",
      image: "https://sinneskueche.ch/preview-image.jpg",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Schlieren",
        addressRegion: "Zürich",
        addressCountry: "CH",
      },
    };

    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.innerHTML = JSON.stringify(schemaData);
    document.head.appendChild(script);

    return () => {
      if (document.head.contains(script)) {
        document.head.removeChild(script);
      }
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener("resize", handleResize);

    const fetchVisibility = async () => {
      try {
        const settingsSnap = await getDocs(collection(db, "course_settings"));
        const visibilityMap = {};
        settingsSnap.docs.forEach((doc) => {
          visibilityMap[doc.id] = doc.data().isVisible !== false;
        });
        setCourseVisibility(visibilityMap);
      } catch (err) {
        console.error("Error fetching course visibility:", err);
      } finally {
        setIsVisibilityLoaded(true);
      }
    };
    fetchVisibility();

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isMenuOpenRef = useRef(false);
  useEffect(() => {
    isMenuOpenRef.current = isMenuOpen;
  }, [isMenuOpen]);

  const coursePlanetsOnly = useMemo(
    () => planets.filter((p) => p.type === "courses"),
    [],
  );
  const visibleDirectCourses = useMemo(
    () => directCoursePlanets.filter((c) => courseVisibility[c.id] !== false),
    [courseVisibility],
  );
  const atelierPlanet = useMemo(
    () => planets.find((p) => p.id === "atelier"),
    [],
  );

  const displayPlanets = useMemo(() => {
    if (isCourseView) return visibleDirectCourses;

    const baseList = [...coursePlanetsOnly, atelierPlanet].filter(Boolean);

    return baseList.map((p) => {
      if (!p.courses) return p;

      const filteredMoons = p.courses.filter((course) => {
        const courseId = course.link?.replace(/\//g, "");
        return courseVisibility[courseId] !== false;
      });

      const moonsToDisplay =
        filteredMoons.length > 0
          ? filteredMoons
          : p.fallback
            ? [p.fallback]
            : [];

      return { ...p, courses: moonsToDisplay };
    });
  }, [
    isCourseView,
    visibleDirectCourses,
    coursePlanetsOnly,
    atelierPlanet,
    courseVisibility,
  ]);

  const touchStartY = useRef(null);
  const touchLocked = useRef(false);

  useEffect(() => {
    if (!isVisibilityLoaded) return;
    const timer = setTimeout(() => setIsLoaded(true), 50);
    return () => clearTimeout(timer);
  }, [isVisibilityLoaded]);

  const handleReset = () => {
    if (activeIndex === null || isResetting || isMenuOpenRef.current) return;
    setIsResetting(true);
    setIsLoaded(false);
    setPreviousIndex(null);
    setActiveIndex(null);
    setTimeout(() => {
      setIsLoaded(true);
      setIsResetting(false);
    }, 400);
  };

  const handleToggleCourseView = (e) => {
    e.stopPropagation();
    if (isResetting || isSwitchingView || isMenuOpenRef.current) return;

    switchTimersRef.current.forEach((id) => clearTimeout(id));
    switchTimersRef.current = [];

    setIsSwitchingView(true);
    setIsLoaded(false);

    const swapTimer = setTimeout(() => {
      setIsCourseView((prev) => !prev);
      setActiveIndex(null);
      setPreviousIndex(null);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsLoaded(true);
        });
      });

      const doneTimer = setTimeout(() => {
        setIsSwitchingView(false);
      }, 450);
      switchTimersRef.current.push(doneTimer);
    }, 220);

    switchTimersRef.current.push(swapTimer);
  };

  const handleSunClick = (e) => {
    e.stopPropagation();
    if (isMenuOpenRef.current || isCourseView) return;

    const atelierIdx = displayPlanets.findIndex((p) => p.id === "atelier");
    if (atelierIdx !== -1) {
      setPreviousIndex(activeIndex);
      setActiveIndex(atelierIdx);
      setScrollDirection("down");
    }
  };

  useEffect(() => {
    if (isCourseView) return;

    const scrollHandler = (direction) => {
      if (isMenuOpenRef.current) return;
      setScrollDirection(direction);
      setActiveIndex((prev) => {
        let nextIndex;
        const total = displayPlanets.length;
        if (direction === "down") {
          nextIndex = prev === null ? 0 : (prev + 1) % total;
        } else {
          nextIndex = prev === null ? 0 : (prev - 1 + total) % total;
        }
        if (nextIndex !== prev) setPreviousIndex(prev);
        return nextIndex;
      });
    };

    const handleWheel = (e) => {
      if (isMenuOpenRef.current) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) < 10) return;
      scrollHandler(e.deltaY > 0 ? "down" : "up");
    };

    const handleTouchStart = (e) => {
      if (isMenuOpenRef.current) return;
      touchStartY.current = e.touches[0].clientY;
      touchLocked.current = false;
    };

    const handleTouchMove = (e) => {
      if (
        isMenuOpenRef.current ||
        touchStartY.current === null ||
        touchLocked.current
      )
        return;
      const deltaY = touchStartY.current - e.touches[0].clientY;
      if (Math.abs(deltaY) < 50) return;
      scrollHandler(deltaY > 0 ? "down" : "up");
      touchStartY.current = null;
      touchLocked.current = true;
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("touchstart", handleTouchStart, { passive: false });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, [displayPlanets.length, isCourseView]);

  const normalGap = planetSize * 0.2;
  const expandedGap = planetSize * 1.1;

  const getPlanetSize = (index) => {
    if (activeIndex === null) return planetSize;
    return activeIndex === index ? planetSize * 2 : planetSize / 3;
  };

  const getOrbitDiameter = (targetIndex) => {
    let distance = sunSize / 2;
    for (let i = coursePlanetsOnly.length - 1; i >= targetIndex; i--) {
      distance += normalGap;
      if (i === targetIndex) distance += planetSize / 2;
      else distance += planetSize;
    }
    return distance * 2;
  };

  const idleTotalHeight =
    coursePlanetsOnly.length * planetSize +
    (coursePlanetsOnly.length - 1) * normalGap +
    sunSize;
  const idleTranslateY = Math.max(
    viewport.height / 2 - idleTotalHeight / 2,
    viewport.height * 0.07,
  );
  const sunTopPosition =
    idleTranslateY +
    coursePlanetsOnly.length * planetSize +
    coursePlanetsOnly.length * normalGap;

  const orbitOffset = isCourseView
    ? coursePlanetsOnly.length - visibleDirectCourses.length
    : 0;

  const computeTranslateY = () => {
    const vh = viewport.height;
    if (activeIndex === null) {
      return idleTranslateY + orbitOffset * (planetSize + normalGap);
    }
    const getAccumulatedHeight = (idx) => {
      let h = 0;
      for (let i = 0; i < idx; i++) {
        h += getPlanetSize(i) + expandedGap;
      }
      return h;
    };
    return (
      vh / 2 -
      getAccumulatedHeight(activeIndex) -
      getPlanetSize(activeIndex) / 2
    );
  };

  const translateY = computeTranslateY();

  const springEase = "cubic-bezier(0.34, 1.56, 0.64, 1)";
  const smoothEase = "cubic-bezier(0.4, 0, 0.2, 1)";
  const currentEase = isSwitchingView
    ? smoothEase
    : previousIndex === null
      ? springEase
      : smoothEase;
  const movementDuration = isSwitchingView
    ? isLoaded
      ? "0.45s"
      : "0.22s"
    : isResetting
      ? "0.6s"
      : activeIndex === null
        ? "1.5s"
        : "0.8s";
  const opacityDuration = isSwitchingView
    ? isLoaded
      ? "0.35s"
      : "0.18s"
    : "0.5s";

  useEffect(() => {
    if (activeIndex !== null && !hasShiftedLeft) {
      setTimeout(() => setHasShiftedLeft(true), 200);
    } else if (activeIndex === null) {
      setHasShiftedLeft(false);
    }
  }, [activeIndex]);

  const targetCenter = { x: viewport.width * 0.4, y: viewport.height * 0.5 };

  // --- CHANGE MOON POSITION ON THE 1ST RING HERE ---
  // 0 = directly left of the sun; increase (e.g. 25, 35, 45) to slide higher up along the ring
  const moonAngleDeg = 25;
  const firstRingRadius = getOrbitDiameter(coursePlanetsOnly.length - 1) / 2;
  const moonAngleRad = (moonAngleDeg * Math.PI) / 180;
  const moonOffsetX = Math.cos(moonAngleRad) * firstRingRadius;
  const moonOffsetY = Math.sin(moonAngleRad) * firstRingRadius;

  return (
    <div
      onClick={handleReset}
      style={{
        height: "100dvh",
        width: "100vw",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        overflow: "hidden",
        position: "relative",
        cursor: activeIndex !== null ? "pointer" : "default",
        pointerEvents: isMenuOpen ? "none" : "auto",
        touchAction: "none",
      }}
    >
      <style>
        {`
          @keyframes microTension {
            0%, 100% { transform: translate(0, 0) rotate(0deg); }
            33% { transform: translate(var(--tx), var(--ty)) rotate(var(--tr)); }
            66% { transform: translate(calc(var(--tx) * -0.7), calc(var(--ty) * 0.5)) rotate(calc(var(--tr) * -0.8)); }
          }
          .tethered-float {
            animation: microTension var(--fdur) ease-in-out infinite;
            animation-delay: var(--fdelay);
          }
        `}
      </style>

      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", zIndex: 4000, pointerEvents: "auto" }}
      >
        <Header
          currentLang={currentLang}
          setCurrentLang={setCurrentLang}
          isPlanetActive={activeIndex !== null}
          isMenuOpen={isMenuOpen}
          onMenuToggle={setIsMenuOpen}
          onReset={handleReset}
        />
      </div>

      <div
        style={{
          position: "absolute",
          top: `${sunTopPosition}px`,
          left: "50%",
          width: sunSize,
          height: sunSize,
          transform: "translateX(-50%)",
          transition: `opacity 0.3s ease-out`,
          opacity:
            activeIndex === null && (isLoaded || isResetting || isSwitchingView)
              ? 1
              : 0,
          pointerEvents: activeIndex === null && !isMenuOpen ? "auto" : "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1,
          cursor: isCourseView ? "default" : "pointer",
        }}
        onClick={handleSunClick}
      >
        {coursePlanetsOnly.map((_, index) => (
          <div
            key={`orbit-${index}`}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: `${getOrbitDiameter(index)}px`,
              height: `${getOrbitDiameter(index)}px`,
              border: "1px solid rgba(28, 7, 0, 0.15)",
              borderRadius: "50%",
              transform: "translate(-50%, -50%)",
              boxSizing: "border-box",
              zIndex: -1,
              pointerEvents: "none",
            }}
          />
        ))}

        {/* Courseview / Senses Moon on the 1st ring to the left of the sun */}
        <div
          onClick={handleToggleCourseView}
          style={{
            position: "absolute",
            top: `calc(50% - ${moonOffsetY}px)`,
            left: `calc(50% - ${moonOffsetX}px)`,
            width: "62px",
            height: "62px",
            transform: isSwitchingView
              ? "translate(-50%, -50%) scale(0.88) rotate(180deg)"
              : "translate(-50%, -50%)",
            opacity: isSwitchingView ? 0.75 : 1,
            zIndex: 3,
            cursor: "pointer",
            transition: "transform 0.25s ease, opacity 0.2s ease",
          }}
          onMouseEnter={(e) => {
            if (!isSwitchingView) {
              e.currentTarget.style.transform =
                "translate(-50%, -50%) scale(1.15)";
            }
          }}
          onMouseLeave={(e) => {
            if (!isSwitchingView) {
              e.currentTarget.style.transform =
                "translate(-50%, -50%) scale(1)";
            }
          }}
        >
          <img
            src={
              isCourseView
                ? viewMoonIcons.senses[currentLang]
                : viewMoonIcons.courseView[currentLang]
            }
            alt={isCourseView ? "Senses" : "Course View"}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        </div>

        <SunPortrait style={{ width: "100%", height: "100%", zIndex: 1 }} />
      </div>

      <div
        onClick={(e) =>
          e.target === e.currentTarget ? handleReset() : e.stopPropagation()
        }
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: activeIndex !== null ? expandedGap : normalGap,
          transform: `translateY(${translateY}px)`,
          transition:
            isResetting || isSwitchingView
              ? "none"
              : `transform ${movementDuration} ${currentEase}, gap 0.5s`,
          width: "fit-content",
          zIndex: 2,
        }}
      >
        {displayPlanets.map((planet, index) => {
          const isAtelier = planet.id === "atelier";
          if (isAtelier && activeIndex === null) return null;

          const ringIndex = index + orbitOffset;
          const radius = !isAtelier ? getOrbitDiameter(ringIndex) / 2 : 0;
          const possibleAngles = [-90, 90, -180, 45, -45];
          let startAngle =
            ringIndex === coursePlanetsOnly.length - 1
              ? 180
              : possibleAngles[ringIndex % possibleAngles.length];
          const currentAngle = isLoaded ? 0 : startAngle;
          let translateX = hasShiftedLeft ? "-10vw" : "0";
          const isVisible =
            activeIndex === null || Math.abs(index - activeIndex) <= 2;
          const isIconOnly = activeIndex !== null && activeIndex !== index;

          return (
            <div
              key={planet.id}
              onClick={(e) => e.stopPropagation()}
              style={{
                zIndex: 2,
                opacity: isLoaded && isVisible ? 1 : 0,
                pointerEvents: isVisible && !isMenuOpen ? "auto" : "none",
                transition: `transform ${movementDuration} ${currentEase}, translate ${movementDuration} ${currentEase}, opacity ${opacityDuration} ease`,
                position: "relative",
                transformOrigin: !isAtelier
                  ? `center ${radius}px`
                  : "center center",
                transform: !isAtelier ? `rotate(${currentAngle}deg)` : "none",
                translate: `${translateX} 0`,
              }}
            >
              <div
                style={{
                  transform: !isAtelier
                    ? `rotate(${-currentAngle}deg)`
                    : "none",
                  transition: `transform ${movementDuration} ${currentEase}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  className={activeIndex === null ? "tethered-float" : ""}
                  style={{
                    transition: "transform 0.4s ease",
                    "--fdur": `${7 + (index % 4)}s`,
                    "--fdelay": `${index * -1.8}s`,
                    "--tx": `${1.5 + (index % 2)}px`,
                    "--ty": `${2.5 + (index % 3)}px`,
                    "--tr": `${0.8 + (index % 2) * 0.4}deg`,
                    transform:
                      hoveredIndex === index ? "scale(1.1)" : "scale(1)",
                  }}
                >
                  <PlanetPortrait
                    planet={planet}
                    language={currentLang}
                    size={getPlanetSize(index)}
                    isIconOnly={isIconOnly}
                    onActivate={() => {
                      if (isMenuOpen) return;
                      if (isCourseView && planet.link) {
                        navigate(planet.link);
                        return;
                      }
                      if (activeIndex === index) {
                        const moonCount = planet.courses?.length || 0;
                        if (moonCount === 1 && planet.courses[0].link) {
                          navigate(planet.courses[0].link);
                          return;
                        }
                        handleReset();
                      } else {
                        setPreviousIndex(activeIndex);
                        setActiveIndex(index);
                      }
                    }}
                    onMouseEnter={() => !isMenuOpen && setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {activeIndex !== null && hasShiftedLeft && (
        <svg
          style={{
            position: "fixed",
            left: targetCenter.x,
            top: targetCenter.y,
            width: 110 * 2 + 4,
            height: 110 * 2 + 4,
            transform: "translate(-50%, -50%)",
            pointerEvents: "none",
            zIndex: 1999,
          }}
        >
          <circle
            cx={110 + 2}
            cy={110 + 2}
            r={110}
            fill="none"
            stroke="#1c070045"
            strokeWidth="0.4"
            strokeDasharray="4 4"
          />
        </svg>
      )}

      {activeIndex !== null &&
        hasShiftedLeft &&
        displayPlanets[activeIndex]?.courses?.map((moon, idx) => (
          <MoonPortrait
            key={`moon-${activeIndex}-${idx}`}
            index={idx}
            totalMoons={displayPlanets[activeIndex].courses.length}
            planetId={displayPlanets[activeIndex].id}
            moon={moon}
            orbitRadius={110}
            currentLang={currentLang}
            enterDirection={scrollDirection === "down" ? "top" : "bottom"}
            planetCenter={targetCenter}
          />
        ))}
    </div>
  );
}
