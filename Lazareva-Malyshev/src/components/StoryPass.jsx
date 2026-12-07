import { useState } from "react";
import { lesson } from "../data";
import { Poem, Tokens } from "./Text";

export function StoryPass({ onNext }) {
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState("ask");
  const [picked, setPicked] = useState(null);
  const item = lesson.story[at];
  const matched = picked === item.expect;
  const last = at === lesson.story.length - 1;
  const past = lesson.story.slice(0, at);

  function answer(say) {
    setPicked(say);
    setPhase("reply");
  }

  function next() {
    if (last) {
      onNext();
      return;
    }
    setAt((n) => n + 1);
    setPhase("ask");
    setPicked(null);
  }

  function again() {
    setAt(0);
    setPhase("ask");
    setPicked(null);
  }

  return (
    <section>
      <p className="kicker">
        {at + 1} / {lesson.story.length}
      </p>

      <details className="fold">
        <summary>The four lines</summary>
        <Poem lines={lesson.lines} />
      </details>

      {past.length > 0 ? (
        <details className="fold">
          <summary>Earlier answers</summary>
          <div className="transcript">
            {past.map((turn, index) => (
              <div className="turn" key={index}>
                <Tokens words={turn.prompt} size="sm" />
                <div className="reply">
                  <Tokens words={turn.reply} size="sm" />
                </div>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <div className="beat" key={`${at}-${phase}`}>
        <Tokens words={item.prompt} />
        {phase === "ask" && item.note ? (
          <p className="aside">
            {item.note.ru} [{item.note.tr}] — {item.note.en}
          </p>
        ) : null}

        {phase === "ask" ? (
          <div className="choices">
            <button className="choice" onClick={() => answer("da")}>
              <Tokens words={[{ ru: "Да", tr: "da" }]} />
            </button>
            <button className="choice" onClick={() => answer("net")}>
              <Tokens words={[{ ru: "Нет", tr: "nyet" }]} />
            </button>
          </div>
        ) : (
          <>
            <div className="reply">
              <p className="judge">
                {matched ? "Yes. Read it once more." : "No. Here is the line."}
              </p>
              <Tokens words={item.reply} />
            </div>
            <div className="actions">
              <button className="btn" onClick={next}>
                {last ? "Find words" : "Next"}
              </button>
              {last ? (
                <button className="btn ghost" onClick={again}>
                  Once more
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
