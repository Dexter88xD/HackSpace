type Props = {
  name: string;
  percent?: number;
};

export function FileUploadProgress({ name, percent }: Props) {
  return (
    <div className="w-full min-w-0 space-y-1">
      <p className="break-words text-sm">
        {percent === 100 ? "Saving" : "Uploading"} {name}…
        {percent !== undefined && percent < 100 && ` ${percent}%`}
      </p>
      <progress
        aria-label={`Upload progress for ${name}`}
        className="block h-2 w-full accent-primary"
        max={100}
        value={percent}
      />
    </div>
  );
}
