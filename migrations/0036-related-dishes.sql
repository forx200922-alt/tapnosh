CREATE TABLE IF NOT EXISTS dish_related (
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  related_dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL,
  PRIMARY KEY (dish_id, related_dish_id),
  CHECK (dish_id <> related_dish_id)
);
CREATE INDEX dish_related_dish_sort_idx ON dish_related(dish_id, sort);
