"use client";

import { useState } from "react";
import Image from "@/components/ui/image";
import { Icon } from "@/components/ui/icon";
import type { InfoContent } from "@/lib/business/validation";

export function InfoImage({ image, primary = false }: {
  image: NonNullable<InfoContent["image"]>;
  primary?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string>();
  return <div className="info-image">
    {failedSource === image.src ? (
      <div className="info-image-unavailable" role="img" aria-label={image.alt}>
        <Icon name="file" />
        <span>Image unavailable</span>
        <small>{image.alt}</small>
      </div>
    ) : (
      <Image src={image.src} alt={image.alt} fill loading={primary ? "eager" : undefined}
        onError={() => setFailedSource(image.src)} sizes={primary
          ? "(max-width: 767px) 100vw, 640px"
          : "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 400px"} />
    )}
  </div>;
}
