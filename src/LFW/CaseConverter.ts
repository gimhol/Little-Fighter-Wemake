export const CASE_STYLE = {
  camel: 'camel',
  pascal: 'pascal',
  snake: 'snake',
  constant: 'constant',
  kebab: 'kebab',
  train: 'train',
  dot: 'dot',
  path: 'path',
  ada: 'ada',
  cobol: 'cobol',
  title: 'title',
  sentence: 'sentence',
  flat: 'flat',
} as const;

export type CaseStyle = keyof typeof CASE_STYLE;
export class CaseConverter {
  static readonly SEPARATOR_RE = /[^\p{L}\p{N}]+/u;
  static readonly LOWER_TO_UPPER_RE = /(\p{Ll}|\p{N})(\p{Lu})/gu;
  static readonly ACRONYM_RE = /(\p{Lu}+)(\p{Lu}\p{Ll})/gu;

  static words(input: string): string[] {
    if (typeof input !== 'string' || input.length === 0) return [];
    return input
      .normalize('NFC')
      .replace(CaseConverter.LOWER_TO_UPPER_RE, '$1 $2')
      .replace(CaseConverter.ACRONYM_RE, '$1 $2')
      .split(CaseConverter.SEPARATOR_RE)
      .filter((word) => word.length > 0)
      .map((word) => word.toLowerCase());
  }

  static camelCase(input: string): string {
    return CaseConverter.words(input)
      .map((word, index) => (index === 0 ? word : CaseConverter.capitalize(word)))
      .join('');
  }

  static pascal(input: string): string {
    return CaseConverter.words(input).map(CaseConverter.capitalize).join('');
  }

  static snake(input: string): string {
    return CaseConverter.words(input).join('_');
  }

  static constant(input: string): string {
    return CaseConverter.words(input).join('_').toUpperCase();
  }

  static kebab(input: string): string {
    return CaseConverter.words(input).join('-');
  }

  static train(input: string): string {
    return CaseConverter.words(input).map(CaseConverter.capitalize).join('-');
  }

  static dot(input: string): string {
    return CaseConverter.words(input).join('.');
  }

  static path(input: string): string {
    return CaseConverter.words(input).join('/');
  }

  static ada(input: string): string {
    return CaseConverter.words(input).map(CaseConverter.capitalize).join('_');
  }

  static cobol(input: string): string {
    return CaseConverter.words(input).join('-').toUpperCase();
  }

  static title(input: string): string {
    return CaseConverter.words(input).map(CaseConverter.capitalize).join(' ');
  }

  static sentence(input: string): string {
    return CaseConverter.words(input)
      .map((word, index) => (index === 0 ? CaseConverter.capitalize(word) : word))
      .join(' ');
  }

  static flat(input: string): string {
    return CaseConverter.words(input).join('');
  }

  static convert(input: string, style: CaseStyle): string {
    switch (style) {
      case 'camel':
        return CaseConverter.camelCase(input);
      case 'pascal':
        return CaseConverter.pascal(input);
      case 'snake':
        return CaseConverter.snake(input);
      case 'constant':
        return CaseConverter.constant(input);
      case 'kebab':
        return CaseConverter.kebab(input);
      case 'train':
        return CaseConverter.train(input);
      case 'dot':
        return CaseConverter.dot(input);
      case 'path':
        return CaseConverter.path(input);
      case 'ada':
        return CaseConverter.ada(input);
      case 'cobol':
        return CaseConverter.cobol(input);
      case 'title':
        return CaseConverter.title(input);
      case 'sentence':
        return CaseConverter.sentence(input);
      case 'flat':
        return CaseConverter.flat(input);
      default: {
        const unreachable: never = style;
        throw new Error(`Unsupported case style: ${String(unreachable)}`);
      }
    }
  }

  static capitalize(word: string): string {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
}