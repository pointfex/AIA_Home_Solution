import NextImage, { type ImageProps } from "next/image";

// CMS visibility is checked on every request; the optimizer cannot revoke cached files.
export default function Image(props: ImageProps) {
  return <NextImage {...props} unoptimized={props.unoptimized ||
    (typeof props.src === "string" && props.src.startsWith("/api/media/"))} />;
}
