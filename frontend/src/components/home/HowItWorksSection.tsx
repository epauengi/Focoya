import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { FAQ_ITEMS, STUDY_STEPS } from "@/data/homeData";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function HowItWorksSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".landing-step-item",
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.62,
            stagger: 0.12,
            ease: "power3.out",
            scrollTrigger: {
              trigger: ".landing-steps-grid",
              start: "top 82%",
              once: true,
            },
          },
        );
      });
    },
    { scope: sectionRef },
  );

  return (
    <section ref={sectionRef} className="landing-section landing-section--band" id="how-it-works">
      <div className="landing-shell">
        <h2 className="landing-section-heading">Từ lúc mở trang đến phiên tập trung đầu tiên</h2>
        <p className="landing-section-lead">
          Ba bước gọn nhẹ để bạn ngồi vào bàn học và duy trì sự tập trung đều đặn mỗi ngày.
        </p>

        <ol className="landing-steps-grid">
          {STUDY_STEPS.map((item) => (
            <li className="landing-step-item" key={item.step}>
              <p className="landing-step-label">{item.step}</p>
              <h3 className="landing-step-title">{item.title}</h3>
              <p className="landing-step-desc">{item.description}</p>
            </li>
          ))}
        </ol>

        <div className="landing-faq-grid">
          <div className="landing-faq-intro">
            <h3 className="landing-faq-heading">Câu hỏi thường gặp</h3>
            <p className="landing-faq-sub">
              Những điều bạn cần biết trước khi bước vào phòng học đầu tiên cùng Focoya.
            </p>
          </div>

          <div className="landing-faq-list">
            {FAQ_ITEMS.map((faq) => (
              <details className="landing-faq-item" key={faq.question}>
                <summary className="landing-faq-summary">
                  <span>{faq.question}</span>
                  <svg className="landing-faq-plus" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </summary>
                <p className="landing-faq-answer">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
