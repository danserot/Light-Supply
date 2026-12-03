const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
      if (!reduceMotion.matches)
        document.querySelector(".hero").classList.add("animated");

      const watched = document.querySelectorAll("[data-motion]");
      if ("IntersectionObserver" in window && !reduceMotion.matches) {
        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                entry.target.classList.add("in-view");
                observer.unobserve(entry.target);
              }
            }
          },
          { threshold: 0.28 },
        );
        watched.forEach((section) => observer.observe(section));
        document
          .querySelector(".application-grid")
          .classList.add("cards-ready");
      }
