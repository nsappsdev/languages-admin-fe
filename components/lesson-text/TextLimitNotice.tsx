export function TextLimitNotice({ length, limit }: { length: number; limit: number }) {
  const excess = length - limit;
  if (excess <= 0) return null;
  return <p role="alert" className="mt-1 text-sm text-rose-700">
    This text is {excess.toLocaleString()} {excess === 1 ? 'character' : 'characters'} over the limit.
    {' '}Shorten it or move part of it to another text before saving.
  </p>;
}
