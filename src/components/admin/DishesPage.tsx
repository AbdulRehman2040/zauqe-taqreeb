import { useState } from 'react';
import ResourceManager from './ResourceManager';

/** Dishes and their categories, which together make the website's custom menu builder. */
export default function DishesPage() {
  const [tab, setTab] = useState<'dishes' | 'categories'>('dishes');
  const [version, setVersion] = useState(0);
  return (
    <div>
      <div className="mb-5 flex gap-1 border-b border-[#ece6da]" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'dishes'} className="adm-tab" onClick={() => setTab('dishes')}>Dishes</button>
        <button type="button" role="tab" aria-selected={tab === 'categories'} className="adm-tab" onClick={() => setTab('categories')}>Categories</button>
      </div>
      {tab === 'dishes'
        ? <ResourceManager key={`d${version}`} resource="dishes" title="Dishes" sub="Everything customers can pick in the custom menu builder on the website." />
        : <ResourceManager key="c" resource="categories" title="Categories" sub="Groups in the menu builder, in the order shown here." onChanged={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
