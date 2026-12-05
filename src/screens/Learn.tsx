import { Link, useSearchParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useCompletedWork, useNewToMe, usePropertyEquipment, useQueue } from '../data/hooks';
import { ErrorState, Loading } from '../components/States';
import { CheckIcon, ChevronRightIcon } from '../components/Icons';
import { QueueCard } from '../components/QueueCard';
import { FilterPills, PageHeader } from '../components/Page';
import { groupByModel, modelsWorkedOn, peopleForModel } from '../lib/equipment';

type Tab = 'equipment' | 'upcoming';

/**
 * Learn (the onboarding module's home). Opens on the hotel's equipment as a
 * reference library; "Your upcoming jobs" lists today's work on equipment you
 * haven't handled yet. Tabs follow Lance's template editor (Details · Steps · Areas).
 */
export function Learn() {
  const { propertyId, propertyName, userId } = useMember();
  const equipment = usePropertyEquipment(propertyId);
  const completed = useCompletedWork(propertyId);
  const queue = useQueue(propertyId);
  const newToMe = useNewToMe(propertyId, true);
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'upcoming' ? 'upcoming' : 'equipment';

  if (equipment.isPending || completed.isPending) return <Loading />;
  if (equipment.isError) return <ErrorState error={equipment.error} onRetry={() => equipment.refetch()} />;
  if (completed.isError) return <ErrorState error={completed.error} onRetry={() => completed.refetch()} />;

  const types = groupByModel(equipment.data);
  const mine = modelsWorkedOn(completed.data, userId);
  const upcoming = (queue.data ?? []).filter((wo) => wo.status !== 'completed' && newToMe.data?.has(wo.id));

  return (
    <section className="page">
      <PageHeader
        title="Learn"
        subtitle={`What the team knows about the equipment at ${propertyName}`}
      />

      <FilterPills
        options={[
          { id: 'equipment', label: 'Equipment', count: types.length },
          { id: 'upcoming', label: 'Your upcoming jobs', count: upcoming.length },
        ]}
        value={tab}
        onChange={(t) => setParams(t === 'equipment' ? {} : { tab: t }, { replace: true })}
      />

      {tab === 'equipment' ? (
        <>
          <p className="muted">
            You’ve worked on <strong>{[...mine].filter((id) => types.some((t) => t.model.id === id)).length}</strong> of{' '}
            {types.length} equipment types here.
          </p>
          <ul className="equipment-grid">
            {types.map((t) => {
              const people = peopleForModel(completed.data, t.model.id);
              const worked = mine.has(t.model.id);
              return (
                <li key={t.model.id}>
                  <Link to={`/learn/${t.model.id}`} className="equip-card">
                    <span className="equip-card__head">
                      <span className="muted small">{t.model.category}</span>
                      {worked ? (
                        <span className="chip-s chip-s--green"><CheckIcon size={14} />Worked on</span>
                      ) : (
                        <span className="chip-s chip-s--neutral">Not yet</span>
                      )}
                    </span>
                    <span className="equip-card__title">{t.model.display_name}</span>
                    <span className="muted small">
                      {t.model.manufacturer} {t.model.model_number}
                    </span>
                    <span className="equip-card__foot">
                      <span>{t.units.length} unit{t.units.length === 1 ? '' : 's'}</span>
                      <span className="muted">
                        {people.length ? `Ask ${people[0].name.split(' ')[0]}` : 'No history yet'}
                      </span>
                      <ChevronRightIcon size={18} className="qcard__chevron" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : upcoming.length === 0 ? (
        <p className="queue__empty">Nothing on today’s list involves new equipment for you.</p>
      ) : (
        <ul className="cards">
          {upcoming.map((wo) => (
            <li key={wo.id}>
              <QueueCard wo={wo} newToMe="chip" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
