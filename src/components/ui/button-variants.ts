import { cva, type VariantProps } from "class-variance-authority";

const buttonVariants = cva(
  "button-motion group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-bold shadow-sm outline-none select-none focus-visible:border-ring active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/85",
        glass:
          "border-border bg-secondary text-secondary-foreground shadow-foreground/5 hover:border-foreground/20 hover:bg-secondary-hover",
        // Flat at rest: a control sitting inside the nav bar, which is already
        // the surface. Pointer and press add a quiet wash (.nav-control).
        nav: "nav-control text-foreground shadow-none",
      },
      size: {
        default: "button-pill h-10 whitespace-nowrap [--pill-height:2.5rem] [--pill-space:0.75rem]",
        sm: "button-pill h-9 whitespace-nowrap text-[0.8rem] [--pill-height:2.25rem] [--pill-space:0.625rem]",
        lg: "button-pill min-h-12 max-w-full py-2 text-center wrap-anywhere [--pill-height:3rem] [--pill-space:1rem]",
        icon: "size-10 whitespace-nowrap",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;
type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>;

export type { ButtonSize, ButtonVariant };
export { buttonVariants };
