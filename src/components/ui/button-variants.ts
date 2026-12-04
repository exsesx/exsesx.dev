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
        default: "h-10 whitespace-nowrap gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        sm: "h-9 whitespace-nowrap gap-1.5 rounded-full px-3 text-[0.8rem] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-12 max-w-full py-2 text-center wrap-anywhere gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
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
