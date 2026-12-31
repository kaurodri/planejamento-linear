"use client"

import { useState } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"

/** A dica abre ao passar o mouse, ao receber o foco e ao tocar, porque no celular não há mouse. O gatilho precisa ter o próprio nome acessível. */
function Tooltip({
  dica,
  className,
  children,
}: {
  dica: string
  className?: string
  children: React.ReactNode
}) {
  const [aberta, setAberta] = useState(false)

  return (
    <TooltipPrimitive.Root open={aberta} onOpenChange={setAberta}>
      <TooltipPrimitive.Trigger
        data-slot="tooltip-trigger"
        type="button"
        delay={200}
        closeOnClick={false}
        className={className}
        onClick={() => setAberta(true)}
      >
        {children}
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner sideOffset={4} className="z-50">
          <TooltipPrimitive.Popup
            data-slot="tooltip-content"
            role="tooltip"
            className="rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground"
          >
            {dica}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export { Tooltip }
