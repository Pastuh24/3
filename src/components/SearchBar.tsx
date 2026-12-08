import { useEffect, useRef } from 'react';
import { Mic, MicOff, Search, Sparkles, X } from 'lucide-react';
import type { SearchMatch } from '../types/country.ts';

interface SearchBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
  suggestions: SearchMatch[];
  showDropdown: boolean;
  onDropdownVisibilityChange: (open: boolean) => void;
  onSelectMatch: (match: SearchMatch) => void;
  isListening: boolean;
  interimTranscript: string;
  onToggleVoice: () => void;
}

export function SearchBar({
  query,
  onQueryChange,
  onSubmit,
  onClear,
  suggestions,
  showDropdown,
  onDropdownVisibilityChange,
  onSelectMatch,
  isListening,
  interimTranscript,
  onToggleVoice
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isListening) {
      inputRef.current?.blur();
      onDropdownVisibilityChange(false);
    }
  }, [isListening, onDropdownVisibilityChange]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    inputRef.current?.blur();
    onSubmit();
  };

  return (
    <div className="search-wrapper">
      <form className="search-form" onSubmit={handleFormSubmit} role="search">
        <Search className="search-icon" size={19} strokeWidth={2.2} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="search-input"
          placeholder={isListening ? 'Говорите название страны...' : 'Страна (можно с опечаткой)...'}
          value={isListening && interimTranscript ? interimTranscript : query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            onDropdownVisibilityChange(true);
          }}
          onFocus={() => {
            if (query.trim().length > 0) {
              onDropdownVisibilityChange(true);
            }
          }}
          aria-label="Название страны"
        />

        {query.length > 0 && !isListening && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              onClear();
              inputRef.current?.focus();
            }}
            aria-label="Очистить поиск"
          >
            <X size={18} />
          </button>
        )}

        <button
          type="button"
          className={`mic-inline-btn ${isListening ? 'is-listening' : ''}`}
          onClick={onToggleVoice}
          aria-label={isListening ? 'Остановить голосовой ввод' : 'Голосовой ввод страны'}
          title={isListening ? 'Остановить запись' : 'Назвать страну голосом'}
        >
          {isListening ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
      </form>

      {showDropdown && suggestions.length > 0 && !isListening && (
        <ul className="suggestions-list" role="listbox" aria-label="Подходящие страны">
          {suggestions.map((item) => {
            const showAliasHint =
              item.matchedVariant.toLowerCase() !== item.country.nameRu.toLowerCase();
            return (
              <li key={item.country.id}>
                <button
                  type="button"
                  className="suggestion-item"
                  onClick={() => {
                    inputRef.current?.blur();
                    onSelectMatch(item);
                  }}
                >
                  <span className="suggestion-name">{item.country.nameRu}</span>
                  <span className="suggestion-meta">
                    {item.isFuzzy && (
                      <span className="fuzzy-badge" title="Похоже по написанию">
                        <Sparkles size={12} />
                        {item.fromLayoutFix ? 'раскладка' : 'похоже'}
                      </span>
                    )}
                    {showAliasHint && (
                      <span className="alias-hint">{item.matchedVariant}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
