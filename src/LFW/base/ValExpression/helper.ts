export const is_ident_char = (c: string | undefined): boolean => !!c && (
  (c >= "a" && c <= "z") ||
  (c >= "A" && c <= "Z") ||
  (c >= "0" && c <= "9") ||
  c === "_"
);

export const is_digit = (c: string | undefined): boolean => !!c && c >= "0" && c <= "9";
