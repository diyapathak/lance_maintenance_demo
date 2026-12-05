import { useState } from 'react';
import { useCompleteWorkOrder } from '../../data/hooks';

/**
 * Closes the job. The write-up is optional on purpose: technicians shouldn't
 * have to document every fix for their name to show up as someone who's done
 * this job before. Leaving the screen without completing keeps the job open.
 */
export function CompleteForm({ workOrderId }: { workOrderId: string }) {
  const complete = useCompleteWorkOrder();
  const [resolution, setResolution] = useState('');

  return (
    <div className="card stack">
      <h2 className="card__title">Finish the job</h2>
      <div className="field">
        <label htmlFor="resolution" className="field__label">
          What fixed it? <span className="muted">(optional)</span>
        </label>
        <textarea
          id="resolution"
          className="input"
          rows={3}
          maxLength={500}
          placeholder="What you found and what you did"
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
        />
        <p className="muted small">Helps the next tech on this equipment. Need help instead? Leave the job open.</p>
      </div>
      {complete.isError && (
        <p className="error-text" role="alert">
          Couldn’t complete the job. {complete.error.message} Try again; a retry never records it twice.
        </p>
      )}
      <button
        className="btn btn--primary btn--block"
        onClick={() => complete.mutate({ workOrderId, resolution })}
        disabled={complete.isPending}
      >
        {complete.isPending ? 'Completing…' : 'Complete job'}
      </button>
    </div>
  );
}
