export function Tokens({ words, size = "md", sounds = true }) {
  return (
    <p className={`line ${size}`} lang="ru">
      {words.map((word, index) => (
        <span className="token" key={`${word.ru}-${index}`}>
          <span className="ru">{word.ru}</span>
          {sounds ? <span className="tr">{word.tr}</span> : null}
        </span>
      ))}
    </p>
  );
}

export function Poem({ lines, focus = null, sounds = true }) {
  const walking = focus !== null;
  return (
    <div className={walking ? "poem walking" : "poem"}>
      {lines.map((line, index) => (
        <p className={focus === index ? "line on" : "line"} lang="ru" key={index}>
          {line.map((word, wordIndex) => (
            <span className="token" key={wordIndex}>
              <span className="ru">{word.ru}</span>
              {sounds ? <span className="tr">{word.tr}</span> : null}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
