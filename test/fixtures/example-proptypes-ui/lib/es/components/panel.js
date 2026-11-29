import React__default from 'react';
import PropTypes from 'prop-types';

const PanelShape = {
  title: PropTypes.string.isRequired,
  isCollapsed: PropTypes.bool
};

const Panel = React__default.forwardRef(function Panel(props, ref) {
  return /*#__PURE__*/React__default.createElement("section", { ref: ref }, props.title);
});
Panel.propTypes = PanelShape;

export { Panel };
