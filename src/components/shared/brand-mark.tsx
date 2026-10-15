import Image from "next/image";
import { BRAND_LOGO_PATH } from "@/lib/brand";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  size?: number;
  className?: string;
  priority?: boolean;
};

export function BrandMark({ size = 40, className, priority = false }: BrandMarkProps) {
  return (
    <Image
      src={BRAND_LOGO_PATH}
      alt="Logotipo SOUZA DRINKS"
      width={size}
      height={size}
      priority={priority}
      className={cn("object-contain", className)}
    />
  );
}
