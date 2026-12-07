import { useEffect, useState } from "react";
import { lesson, steps } from "./data";
import { FindPass } from "./components/FindPass";
import { ReadPass } from "./components/ReadPass";
import { Shelf } from "./components/Shelf";
import { StoryPass } from "./components/StoryPass";
import { WordsPass } from "./components/WordsPass";

export default function App() {
  const [view, setView] = useState("shelf");
  const [opened, setOpened] = useState(false);
  const [lessonKey, setLessonKey] = useState(0);
  const [step, setStep] = useState("read");
  const [line, setLine] = useState(0);
  const [beat, setBeat] = useState(0);
  const inProgress = step !== "read" || line !== 0 || beat !== 0;

  useEffect(() => {
    document.title =
      view === "shelf" ? "Russian Beat" : "Урок 0. Мишка Russian Beat";
  }, [view, step]);

  function openLesson() {
    setOpened(true);
    setView("lesson");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function restartLesson() {
    setStep("read");
    setLine(0);
    setBeat(0);
    setLessonKey((key) => key + 1);
    setOpened(true);
    setView("lesson");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function go(next) {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goHome() {
    setView("shelf");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <header className="mast">
        <div className="mast-inner">
          <div className="mast-id">
            <button className="mast-brand" onClick={goHome}>
              Russian Beat
            </button>
            <p className="mast-tag">English through one story</p>
          </div>
          {view === "lesson" ? (
            <div className="mast-side">
              <button className="mast-link" onClick={goHome}>
                Lessons
              </button>
              <p className="mast-here" lang="ru">
                <span>0</span> Мишка
              </p>
            </div>
          ) : (
            <p className="mast-here">Four lessons</p>
          )}
        </div>
      </header>
      {view === "shelf" ? (
        <main className="frame wide">
          <Shelf onOpen={openLesson} onRestart={restartLesson} inProgress={inProgress} />
        </main>
      ) : null}
      {opened ? (
        <div hidden={view !== "lesson"}>
          <Lesson
            key={lessonKey}
            step={step}
            line={line}
            beat={beat}
            onStep={go}
            onLine={setLine}
            onBeat={setBeat}
          />
        </div>
      ) : null}
    </>
  );
}

function Lesson({ step, line, beat, onStep, onLine, onBeat }) {
  const current = steps.findIndex((item) => item.id === step);

  function nextBeat() {
    const total = lesson.vocab[line].beats.length;
    if (beat < total - 1) {
      onBeat(beat + 1);
      return;
    }
    onLine(line + 1);
    onBeat(0);
  }

  return (
    <main className="frame">
      <article className="page">
        <div className="lesson-top">
          <h1>{steps[current].label}</h1>
          <p className="player-count">
            {current + 1} / {steps.length}
          </p>
        </div>

        <nav className="steps" aria-label="Lesson steps">
          {steps.map((item, index) => (
            <button
              key={item.id}
              className={index < current ? "done" : undefined}
              onClick={() => onStep(item.id)}
              aria-current={step === item.id ? "step" : undefined}
            >
              <span>{item.n}</span>
              {item.label}
            </button>
          ))}
        </nav>

        {step === "read" ? <ReadPass onNext={() => onStep("words")} /> : null}
        {step === "words" ? (
          <WordsPass
            line={line}
            beat={beat}
            onBeat={nextBeat}
            onNext={() => onStep("story")}
          />
        ) : null}
        {step === "story" ? <StoryPass onNext={() => onStep("find")} /> : null}
        {step === "find" ? <FindPass onAgain={() => onStep("read")} /> : null}
      </article>
    </main>
  );
}
