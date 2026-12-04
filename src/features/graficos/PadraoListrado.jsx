// Padrão SVG listrado (45°) para meses futuros "comprometido": mesma cor da série, não outra cor.
export default function PadraoListrado({ id, cor }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
      <rect width="6" height="6" fill={cor} fillOpacity="0.28" />
      <rect width="3" height="6" fill={cor} />
    </pattern>
  );
}
