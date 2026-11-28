import Image from "next/image";
import { cn } from "@/lib/utils";

type ReplayLogoProps = {
  iconOnly?: boolean;
  className?: string;
};

export function ReplayLogo({ iconOnly = false, className }: ReplayLogoProps) {
  const contrastClass =
    "dark:brightness-[2.2] dark:drop-shadow-[0_1px_6px_rgba(255,244,232,0.12)]";

  if (iconOnly) {
    return (
      <Image
        src="/brand/replay-mark.svg"
        alt="Replay"
        width={256}
        height={256}
        priority
        className={cn("size-10", contrastClass, className)}
      />
    );
  }

  return (
    <Image
      src="/brand/replay-logo.svg"
      alt="Replay"
      width={720}
      height={240}
      priority
      className={cn("h-10 w-auto", contrastClass, className)}
    />
  );
}
