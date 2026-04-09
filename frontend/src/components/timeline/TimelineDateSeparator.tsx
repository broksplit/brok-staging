type Props = { label: string };

export default function TimelineDateSeparator({ label }: Props) {
  return (
    <div className="flex items-center gap-3 my-6 text-xs text-brok-muted/90">
      <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      <span className="shrink-0 font-medium tracking-wide">{label}</span>
      <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
    </div>
  );
}
