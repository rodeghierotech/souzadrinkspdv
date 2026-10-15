import {
  Beer,
  CupSoda,
  Package,
  Target,
  Wine,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  cerveja: Beer,
  copao: Wine,
  combo: Target,
  bebida: CupSoda,
  outro: Package,
};

type CategoriaIconProps = LucideProps & {
  categoria: string;
};

export function CategoriaIcon({ categoria, ...props }: CategoriaIconProps) {
  const Icon = CATEGORY_ICONS[categoria] ?? Package;

  return <Icon {...props} />;
}
