import { EntitySubscriberInterface, EventSubscriber, InsertEvent } from 'typeorm';

@EventSubscriber()
export class CreatedAtSubscriber implements EntitySubscriberInterface {
    beforeInsert(event: InsertEvent<object>): void {
        const column = event.metadata.createDateColumn;

        if (column && event.entity && column.getEntityValue(event.entity) === undefined) {
            column.setEntityValue(event.entity, new Date());
            event.metadata.updateDateColumn?.setEntityValue(event.entity, new Date());
        }
    }
}
