import React from 'react';
import { generateReactKey, useUtilComponent } from '@mito-forms/core';
import type { FieldsetProps, UtilityButtonProps } from '@mito-forms/core';

/** Renders a fieldset as one table row; used by the ListEditor. */
export const TableRowFieldsetDecorator: React.FunctionComponent<FieldsetProps> = ({
  onRowDelete,
  children,
}) => {
  const DeleteRowButton = useUtilComponent<UtilityButtonProps>('deleteRowButton');
  const fieldChildren = Array.isArray(children) ? children : [children];
  return (
    <tr className="border-b border-border">
      {fieldChildren.map((field, index) => {
        if (field.type === 'divider') {
          return null;
        }
        return (
          <td key={generateReactKey('list-item', `${index}`)} className="px-2 py-2 align-top">
            {field}
          </td>
        );
      })}
      {onRowDelete && (
        <td className="px-2 py-2 align-bottom w-px whitespace-nowrap">
          <DeleteRowButton showIcon={true} onClick={onRowDelete} />
        </td>
      )}
    </tr>
  );
};

TableRowFieldsetDecorator.displayName = 'TableRowFieldsetDecorator';
