type UploadProgressProps = {
  percent: number | null;
  label: string;
  completionLabel: string;
};

export default function UploadProgress({ percent, label, completionLabel }: UploadProgressProps) {
  if (percent === null) return null;
  const stage = percent === 100 ? completionLabel : percent === 0 ? "Preparing " + label.toLowerCase() : "Uploading " + label.toLowerCase();

  return (
    <div className="media-upload-progress">
      <div className="media-upload-progress-caption">
        <span role="status" data-feedback="info">{stage}</span>
        <span aria-hidden="true">{percent}%</span>
      </div>
      <div className="media-upload-track" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span className="media-upload-fill" style={{ width: percent + "%" }} />
      </div>
    </div>
  );
}
