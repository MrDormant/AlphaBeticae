import bear from "../../assets/mishka.jpg";
import { catalog } from "../data";

const passes = [
  ["Read", "The whole story, out loud. The sound sits under each word."],
  ["Words", "One question at a time, answered in the words of the line."],
  ["Yes or no", "Say да or нет. The reply puts the true sentence back."],
  ["Find words", "The same words, hidden in a square of letters."],
];

export function Shelf({ onOpen, onRestart, inProgress }) {
  return (
    <article className="page">
      <header className="intro">
        <h1>Lessons</h1>
        <p className="lede">
          One story, four times. You read it, take the words apart, answer да or нет, then find the words by sight.
        </p>
      </header>

      <ol className="track">
        {catalog.map((item) =>
          item.ready ? (
            <li className="card" key={item.id}>
              <img src={bear} alt="" />
              <div className="card-body">
                <p className="card-n">Lesson {item.id}</p>
                <h2 lang="ru">{item.title}</h2>
                <p className="card-blurb">{item.blurb}</p>
                <div className="card-actions">
                  <button className="btn" onClick={onOpen}>
                    {inProgress ? "Continue" : "Start"}
                  </button>
                  {inProgress ? (
                    <button className="text-btn" onClick={onRestart}>
                      Start over
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ) : (
            <li className="card later" key={item.id}>
              <div className="card-plate" aria-hidden="true">
                {item.id}
              </div>
              <div className="card-body">
                <p className="card-n">Later</p>
                <h2>Lesson {item.id}</h2>
                <p className="card-blurb">This story is still being prepared. Start with Мишка.</p>
              </div>
            </li>
          ),
        )}
      </ol>

      <section className="method" aria-label="What you do in a lesson">
        <h2>What you do in a lesson</h2>
        <ol className="passes">
          {passes.map(([title, copy], index) => (
            <li key={title}>
              <span>{index + 1}</span>
              <strong>{title}</strong>
              <p>{copy}</p>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
