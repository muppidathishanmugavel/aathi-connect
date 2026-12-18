import React from 'react';
import { CORE_LANGUAGES, OTHER_LANGUAGES } from '../data/indianLanguages';

interface LanguageSelectOptionsProps {
  /** Optional set of language codes that already have generated/translated content. */
  readyCodes?: Set<string>;
  /** Suffix appended when a language code exists in readyCodes (e.g. " ✓" or " ✓ Ready"). */
  readySuffix?: string;
}

/** Grouped select options prioritizing Core 6 (TA, EN, ML, TE, KN, HI) above the remaining 17 Indian languages. */
export const LanguageSelectOptions: React.FC<LanguageSelectOptionsProps> = ({
  readyCodes,
  readySuffix = ' ✓',
}) => (
  <>
    <optgroup label="Core 6 (Tamil, English, Malayalam, Telugu, Kannada, Hindi)">
      {CORE_LANGUAGES.map((l) => (
        <option key={l.code} value={l.code}>
          {l.nameEn} ({l.nameNative}){readyCodes?.has(l.code) ? readySuffix : ''}
        </option>
      ))}
    </optgroup>
    <optgroup label="Other 17 Indian Languages">
      {OTHER_LANGUAGES.map((l) => (
        <option key={l.code} value={l.code}>
          {l.nameEn} ({l.nameNative}){readyCodes?.has(l.code) ? readySuffix : ''}
        </option>
      ))}
    </optgroup>
  </>
);
