import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Globe2,
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  Share,
  Sparkles
} from 'lucide-react';
import { ContourMap, type ContourMapHandle } from './components/ContourMap.tsx';
import { SearchBar } from './components/SearchBar.tsx';
import { buildCountryDataset } from './data/buildCountries.ts';
import { usePwaInstall } from './hooks/usePwaInstall.ts';
import { useVoiceInput } from './hooks/useVoiceInput.ts';
import {
  buildCountrySearchIndex,
  normalizeRussianQuery,
  searchCountries,
  searchVoiceAlternatives
} from './search/fuzzyRussian.ts';
import type { CountryEntry, SearchMatch } from './types/country.ts';

interface FeedbackState {
  kind: 'info' | 'error';
  text: string;
}

export function App() {
  const { countries } = useMemo(() => buildCountryDataset(), []);
  const searchIndex = useMemo(() => buildCountrySearchIndex(countries), [countries]);

  const mapRef = useRef<ContourMapHandle | null>(null);

  const [query, setQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<SearchMatch | null>(null);
  const [inputUsedForMatch, setInputUsedForMatch] = useState<string>('');
  const [alternatives, setAlternatives] = useState<SearchMatch[]>([]);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);

  const { canPromptInstall, isIosInstallable, promptInstall } = usePwaInstall();

  const liveSuggestions = useMemo(() => {
    if (!query.trim()) return [];
    return searchCountries(query, searchIndex, 5);
  }, [query, searchIndex]);

  const applySelection = useCallback((matches: SearchMatch[], sourceInput: string) => {
    if (matches.length === 0) {
      setSelectedMatch(null);
      setAlternatives([]);
      setInputUsedForMatch('');
      setFeedback({
        kind: 'error',
        text: `Страна «${sourceInput}» не найдена. Попробуйте уточнить название.`
      });
      return;
    }

    const top = matches[0];
    setSelectedMatch(top);
    setInputUsedForMatch(sourceInput);
    setQuery(top.country.nameRu);
    setShowDropdown(false);
    setFeedback(null);

    // Show close runner-ups so ambiguous typos (e.g. Иран / Ирак) can be switched in 1 tap
    const runnerUps = matches
      .slice(1, 4)
      .filter((m) => m.country.id !== top.country.id && top.score - m.score < 0.24);
    setAlternatives(runnerUps);
  }, []);

  const handleVoiceAlternatives = useCallback(
    (alts: string[]) => {
      const { transcriptUsed, matches } = searchVoiceAlternatives(alts, searchIndex, 5);
      if (matches.length === 0) {
        setQuery(transcriptUsed);
        applySelection([], transcriptUsed);
        return;
      }
      applySelection(matches, transcriptUsed);
    },
    [applySelection, searchIndex]
  );

  const voice = useVoiceInput({ onAlternatives: handleVoiceAlternatives });

  const handleToggleVoice = useCallback(() => {
    setFeedback(null);
    if (voice.isListening) {
      voice.stopListening();
    } else {
      voice.startListening();
    }
  }, [voice]);

  const handleSubmit = useCallback(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const matches = searchCountries(trimmed, searchIndex, 5);
    applySelection(matches, trimmed);
  }, [applySelection, query, searchIndex]);

  const handleSelectFromDropdown = useCallback(
    (match: SearchMatch) => {
      const typed = query.trim();
      const rest = liveSuggestions.filter((m) => m.country.id !== match.country.id);
      applySelection([match, ...rest], typed || match.country.nameRu);
    },
    [applySelection, liveSuggestions, query]
  );

  const handleClear = useCallback(() => {
    setQuery('');
    setShowDropdown(false);
    setSelectedMatch(null);
    setAlternatives([]);
    setInputUsedForMatch('');
    setFeedback(null);
    voice.clearError();
  }, [voice]);

  const selectedCountry: CountryEntry | null = selectedMatch?.country ?? null;

  const showCorrectedNote = useMemo(() => {
    if (!selectedMatch || !inputUsedForMatch) return false;
    const normInput = normalizeRussianQuery(inputUsedForMatch, true);
    const normCountry = normalizeRussianQuery(selectedMatch.country.nameRu, false);
    return normInput !== normCountry;
  }, [selectedMatch, inputUsedForMatch]);

  const activeError = voice.errorMessage || (feedback?.kind === 'error' ? feedback.text : null);

  return (
    <div className="app-shell">
      <header className="top-hud">
        <div className="brand-row">
          <div className="brand-pill">
            <Globe2 size={16} strokeWidth={2.2} />
            <span>Контурная карта</span>
          </div>

          {canPromptInstall && (
            <button
              type="button"
              className="install-pill"
              onClick={() => void promptInstall()}
            >
              <Download size={14} />
              <span>Установить</span>
            </button>
          )}

          {isIosInstallable && (
            <button
              type="button"
              className="install-pill"
              onClick={() => setShowIosTip((prev) => !prev)}
            >
              <Share size={14} />
              <span>На экран</span>
            </button>
          )}
        </div>

        <SearchBar
          query={query}
          onQueryChange={(val) => {
            setQuery(val);
            setFeedback(null);
            voice.clearError();
          }}
          onSubmit={handleSubmit}
          onClear={handleClear}
          suggestions={liveSuggestions}
          showDropdown={showDropdown}
          onDropdownVisibilityChange={setShowDropdown}
          onSelectMatch={handleSelectFromDropdown}
          isListening={voice.isListening}
          interimTranscript={voice.interimTranscript}
          onToggleVoice={handleToggleVoice}
        />

        {showIosTip && (
          <div className="status-banner info" role="status">
            <span>
              Чтобы установить на iPhone/iPad: нажмите «Поделиться» внизу Safari, затем «На экран
              «Домой»».
            </span>
            <button
              type="button"
              className="banner-close"
              onClick={() => setShowIosTip(false)}
              aria-label="Закрыть подсказку"
            >
              ×
            </button>
          </div>
        )}

        {voice.isListening && (
          <div className="status-banner listening" role="status">
            <span className="pulse-dot" />
            <span>
              {voice.interimTranscript
                ? `Слышу: «${voice.interimTranscript}»`
                : 'Слушаю... Назовите страну по-русски'}
            </span>
          </div>
        )}

        {activeError && !voice.isListening && (
          <div className="status-banner error" role="alert">
            <span>{activeError}</span>
          </div>
        )}

        {alternatives.length > 0 && !showDropdown && !voice.isListening && (
          <div className="alternatives-row" aria-label="Похожие варианты">
            <span className="alt-label">Похожие:</span>
            {alternatives.map((alt) => (
              <button
                key={alt.country.id}
                type="button"
                className="alt-chip"
                onClick={() => applySelection([alt, ...alternatives], alt.country.nameRu)}
              >
                {alt.country.nameRu}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="map-stage">
        <ContourMap
          ref={mapRef}
          countries={countries}
          selectedCountry={selectedCountry}
          onMapTap={() => setShowDropdown(false)}
        />
      </main>

      <div className="bottom-hud">
        {selectedMatch ? (
          <div className="selected-card" aria-live="polite">
            <div className="selected-main">
              <span className="country-dot" />
              <div className="selected-texts">
                <strong className="selected-title">{selectedMatch.country.nameRu}</strong>
                {showCorrectedNote && (
                  <span className="selected-sub">
                    <Sparkles size={12} />
                    по запросу «{inputUsedForMatch}»
                  </span>
                )}
              </div>
            </div>
            <div className="selected-actions">
              <button
                type="button"
                className="mini-action-btn"
                onClick={() => mapRef.current?.focusSelected()}
                aria-label="Приблизить к стране"
                title="Приблизить к стране"
              >
                <Crosshair size={16} />
              </button>
              <button
                type="button"
                className="mini-action-btn"
                onClick={() => {
                  handleClear();
                  mapRef.current?.resetView();
                }}
                aria-label="Снять выделение"
                title="Снять выделение"
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </div>
        ) : (
          <div className="hint-pill">
            Введите название страны или нажмите на микрофон
          </div>
        )}

        <div className="right-controls">
          <div className="zoom-stack" role="group" aria-label="Масштаб карты">
            <button
              type="button"
              className="zoom-btn"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Приблизить карту"
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              className="zoom-btn"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Отдалить карту"
            >
              <Minus size={19} />
            </button>
            <button
              type="button"
              className="zoom-btn"
              onClick={() => mapRef.current?.resetView()}
              aria-label="Показать весь мир"
              title="Весь мир"
            >
              <Globe2 size={18} />
            </button>
          </div>

          <button
            type="button"
            className={`voice-fab ${voice.isListening ? 'is-listening' : ''}`}
            onClick={handleToggleVoice}
            aria-label={voice.isListening ? 'Остановить запись' : 'Назвать страну голосом'}
          >
            {voice.isListening ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
